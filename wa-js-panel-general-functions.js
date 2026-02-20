const GeneralFunctions = {
    init: async function() {
        console.log("Initializing GeneralFunctions...");
        
        // 确保IDBHelper可用
        this.IDBHelper = window.IDBHelper || null;
        
        // 只绑定一次方法到实例
        this.isAuthenticated = this.isAuthenticated.bind(this);
        this.logout = this.logout.bind(this);
        this.updateAutoHideListener = this.updateAutoHideListener.bind(this);
        this.savePanelVisibilityConfig = this.savePanelVisibilityConfig.bind(this);
        this.loadPanelVisibilityConfig = this.loadPanelVisibilityConfig.bind(this);
        this.saveSearchLimit = this.saveSearchLimit.bind(this);
        this.loadSearchLimit = this.loadSearchLimit.bind(this);
        this.saveConcurrentLimit = this.saveConcurrentLimit.bind(this);
        this.loadConcurrentLimit = this.loadConcurrentLimit.bind(this);
        this.saveTranscriptionConfig = this.saveTranscriptionConfig.bind(this);
        this.loadTranscriptionConfig = this.loadTranscriptionConfig.bind(this);
        this.saveLinkPreviewConfig = this.saveLinkPreviewConfig.bind(this);
        this.loadLinkPreviewConfig = this.loadLinkPreviewConfig.bind(this);        
        this.initTranscriptionButton = this.initTranscriptionButton.bind(this);
        this.bindEvents = this.bindEvents.bind(this);
        this.savePresenceConfig = this.savePresenceConfig.bind(this);
        this.loadPresenceConfig = this.loadPresenceConfig.bind(this);
        this.saveAutoDelayConfig = this.saveAutoDelayConfig.bind(this);
        this.loadAutoDelayConfig = this.loadAutoDelayConfig.bind(this);
        
        // 添加样式
        this.addStyles();
        
        try {
            // 加载设置
            const panelVisibilityConfig = await this.loadPanelVisibilityConfig();
            const searchLimit = await this.loadSearchLimit();
            const concurrentLimit = await this.loadConcurrentLimit();
            const transcriptionConfig = await this.loadTranscriptionConfig();
            const linkPreviewEnabled = await this.loadLinkPreviewConfig();
            const avatarButtonEnabled = await this.loadAvatarButtonConfig();
            const searchMethod = await this.loadSearchMethod();
            const wppLimits = await this.loadWppLimits();
            const presenceConfig = await this.loadPresenceConfig();
            const autoDelayConfig = await this.loadAutoDelayConfig();

            // 设置面板属性
            WA_JS_Panel.panelVisibility = panelVisibilityConfig;
            WA_JS_Panel.searchMessageLimit = searchLimit || 30; 
            WA_JS_Panel.searchConcurrentLimit = concurrentLimit || 5;
            WA_JS_Panel.openaiApiKey = transcriptionConfig.apiKey;
            WA_JS_Panel.transcriptionEnabled = transcriptionConfig.enabled;
            WA_JS_Panel.linkPreviewEnabled = linkPreviewEnabled;
            WA_JS_Panel.avatarButtonEnabled = avatarButtonEnabled;
            WA_JS_Panel.wppLimits = wppLimits;
            WA_JS_Panel.presenceConfig = presenceConfig; // 确保presenceConfig被保存到WA_JS_Panel中
            WA_JS_Panel.autoDelayConfig = autoDelayConfig; // 保存自动延迟设置

            if (transcriptionConfig.enabled) {
                await this.initTranscriptionButton();
            }   

            // 初始化用户信息位置监听器
            this.initUserInfoPositionListeners();

            // 应用 WPP 限制设置 - 添加防御性检查
            try {
                if (window.WPP && window.WPP.conn && typeof window.WPP.conn.setLimit === 'function') {
                    // 优先应用无需 ServerProps 的设置（这些总是可用）
                    if (wppLimits.unlimitedPin !== undefined) {
                        WPP.conn.setLimit('unlimitedPin', wppLimits.unlimitedPin);
                        console.log('✅ unlimitedPin 已设置为:', wppLimits.unlimitedPin);
                    }
                    if (wppLimits.maxFileSize) {
                        WPP.conn.setLimit('maxFileSize', wppLimits.maxFileSize);
                        console.log('✅ maxFileSize 已设置为:', wppLimits.maxFileSize);
                    }
                    if (wppLimits.maxShare) {
                        WPP.conn.setLimit('maxShare', wppLimits.maxShare);
                        console.log('✅ maxShare 已设置为:', wppLimits.maxShare);
                    }
                    
                    // 需要 ServerProps 的设置
                    if (window.WPP.conn.ServerProps) {
                        if (wppLimits.maxMediaSize) {
                            WPP.conn.setLimit('maxMediaSize', wppLimits.maxMediaSize);
                            console.log('✅ maxMediaSize 已设置为:', wppLimits.maxMediaSize);
                        }
                        if (wppLimits.statusVideoMaxDuration) {
                            WPP.conn.setLimit('statusVideoMaxDuration', wppLimits.statusVideoMaxDuration);
                            console.log('✅ statusVideoMaxDuration 已设置为:', wppLimits.statusVideoMaxDuration);
                        }
                    } else {
                        console.warn('⚠️ ServerProps 不可用，maxMediaSize 和 statusVideoMaxDuration 无法设置');
                    }
                    
                    // 确保设置被保存到存储中
                    await this.saveWppLimits(wppLimits);
                }
                
                // 应用在线状态设置
                if (window.WPP && window.WPP.conn) {
                    // 先应用keepAlive设置
                    if (presenceConfig && typeof window.WPP.conn.setKeepAlive === 'function') {
                        const keep = presenceConfig.keepAlive || false;
                        const res = await WPP.conn.setKeepAlive(keep);
                        if (keep) {
                            const ok = (res === undefined) ? true : !!res;
                            console.log(`[KeepAlive:init] await WPP.conn.setKeepAlive(${keep}) =>`, ok);
                        }
                    }
                    
                    // 再应用在线状态设置
                    if (presenceConfig && presenceConfig.available !== undefined) {
                        if (presenceConfig.available === true && typeof window.WPP.conn.markAvailable === 'function') {
                            await WPP.conn.markAvailable();
                        } else if (presenceConfig.available === false && typeof window.WPP.conn.markUnavailable === 'function') {
                            await WPP.conn.markUnavailable();
                        }
                    }
                }
            } catch (error) {
                console.error('无法设置 WPP 限制或在线状态:', error.message);
                // 继续执行，不中断初始化流程
            }

            // 个人资料区直接展示在顶部
            const profileHtml = `
                <div id="profilePanel" style="margin-bottom: 18px; display: flex; flex-direction: column; align-items: flex-start; gap: 12px;">
                    <div style="display: flex; align-items: center; gap: 16px;">
                        <div id="profileAvatarBox" style="position: relative; width: 64px; height: 64px;">
                            <img id="profileAvatar" src="" alt="头像" style="width: 64px; height: 64px; border-radius: 50%; object-fit: cover; border: 2px solid var(--wa-panel-border-color); background: #eee; display: block;">
                            <input type="file" id="profileAvatarInput" accept="image/*" style="display: none;">
                            <button id="profileAvatarUploadBtn" title="上传头像" class="avatar-float-btn" style="display:none;position: absolute; bottom: -8px; right: -8px; background: #25d366; color: #fff; border: none; border-radius: 50%; width: 28px; height: 28px; font-size: 18px; cursor: pointer; z-index:2; box-shadow:0 2px 6px rgba(37,211,102,0.15);">✎</button>
                            <button id="profileAvatarRemoveBtn" title="移除头像" class="avatar-float-btn" style="display:none;position: absolute; top: -8px; right: -8px; background: #f44336; color: #fff; border: none; border-radius: 50%; width: 22px; height: 22px; font-size: 14px; cursor: pointer; z-index:2; box-shadow:0 2px 6px rgba(244,67,54,0.15);">✕</button>
                        </div>
                        <div style="display: flex; flex-direction: column; gap: 8px;">
                            <div style="display: flex; align-items: center; gap: 8px;">
                                <input id="profileNameInput" type="text" style="font-size: 16px; font-weight: bold; width: 180px;" maxlength="25">
                                <button id="profileNameSaveBtn" style="padding: 4px 10px; font-size: 13px;">保存</button>
                            </div>
                            <div style="display: flex; align-items: center; gap: 8px;">
                                <input id="profileStatusInput" type="text" style="font-size: 14px; width: 180px;" maxlength="139">
                                <button id="profileStatusSaveBtn" style="padding: 4px 10px; font-size: 13px;">保存</button>
                            </div>
                            <div id="profileBusinessTag" style="font-size: 13px; color: #36f593; display: none; background: #e6fff3; border-radius: 4px; padding: 2px 8px;">企业账号</div>
                            <div id="profileIdRow" style="display: flex; align-items: center; gap: 8px; margin-bottom: 2px;">
                                <span style="font-size: 13px; color: #888;">账号ID：</span>
                                <span id="profileId" style="font-size: 13px; color: #333; user-select: all;"></span>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            
            const htmlContent = `
                ${profileHtml}
                <h4>通用功能</h4>
                <div style="margin: 10px 0;">
                    <label style="display: flex; align-items: center; gap: 8px;">
                        <input type="checkbox" id="enableLinkPreview" ${WA_JS_Panel.linkPreviewEnabled ? 'checked' : ''}>
                        <span>启用链接预览</span>
                    </label>
                </div>
                <div style="margin: 10px 0;">
                    <label style="display: flex; align-items: center; gap: 8px;">
                        <input type="checkbox" id="enableAvatarButton" ${WA_JS_Panel.avatarButtonEnabled !== false ? 'checked' : ''}>
                        <span>使用头像作为主按钮图标</span>
                    </label>
                </div>                
                <div style="margin: 10px 0;">
                    <label style="display: flex; align-items: center; gap: 8px;">
                        <input type="checkbox" id="raidMode">
                        <span>炸群模式</span>
                        <input type="number" id="raidCount" value="100" min="1" max="99999" style="
                            width: 60px;
                            padding: 5px;
                            border: 1px solid #ddd;
                            border-radius: 4px;
                            font-size: 14px;
                            display: none;">
                        <span style="font-size: 12px; color: #666; display: none;" id="raidCountHint">次数</span>
                    </label>
                </div>                
                <div style="margin: 10px 0;">
                    <label style="display: flex; align-items: center; gap: 8px;">
                        <input type="checkbox" id="enhancedInputToggle" ${localStorage.getItem('enhancedInputEnabled') === 'true' ? 'checked' : ''}>
                        <span>增强输入框</span>
                    </label>
                </div>                
                <div style="margin: 5px 0;">
                    <label style="display: flex; align-items: center; gap: 8px;">
                        <input type="checkbox" id="enableVoiceTranscription" ${WA_JS_Panel.transcriptionEnabled ? 'checked' : ''}>
                        <span>启用语音转录功能</span>
                    </label>
                </div>
                <div style="margin: 10px 0;">
                    <label style="display: flex; align-items: center; gap: 8px;">
                        <span>OpenAI API Key：</span>
                        <input type="password" id="openaiApiKey" value="${WA_JS_Panel.openaiApiKey || ''}" style="
                            width: 240px;
                            padding: 5px;
                            border: 1px solid #ddd;
                            border-radius: 4px;
                            font-size: 14px;">
                    </label>
                </div> 
                <div style="margin: 10px 0;">
                    <details>
                        <summary style="cursor: pointer; padding: 5px 0;">在线状态设置</summary>
                        <div style="margin-left: 20px; margin-top: 10px;">
                            <div style="margin: 5px 0;">
                                <label style="display: flex; align-items: center; gap: 8px;">
                                    <input type="checkbox" id="keepAliveEnabled" ${WA_JS_Panel.presenceConfig?.keepAlive ? 'checked' : ''}>
                                    <span>强制保持连接活跃</span>
                                </label>
                            </div>
                            <div style="margin: 10px 0;">
                                <label style="margin-bottom: 5px; display: block;">在线状态:</label>
                                <div class="presence-options" style="display: flex; gap: 10px; margin-bottom: 15px;">
                                    <label class="presence-option" style="flex: 1; position: relative;">
                                        <input type="radio" name="presenceStatus" value="default" ${WA_JS_Panel.presenceConfig?.available === undefined ? 'checked' : ''} style="position: absolute; opacity: 0;">
                                        <div class="option-box ${WA_JS_Panel.presenceConfig?.available === undefined ? 'selected' : ''}">
                                            <span>默认</span>
                                        </div>
                                    </label>
                                    <label class="presence-option" style="flex: 1; position: relative;">
                                        <input type="radio" name="presenceStatus" value="available" ${WA_JS_Panel.presenceConfig?.available === true ? 'checked' : ''} style="position: absolute; opacity: 0;">
                                        <div class="option-box ${WA_JS_Panel.presenceConfig?.available === true ? 'selected' : ''}">
                                            <span>在线</span>
                                        </div>
                                    </label>
                                    <label class="presence-option" style="flex: 1; position: relative;">
                                        <input type="radio" name="presenceStatus" value="unavailable" ${WA_JS_Panel.presenceConfig?.available === false ? 'checked' : ''} style="position: absolute; opacity: 0;">
                                        <div class="option-box ${WA_JS_Panel.presenceConfig?.available === false ? 'selected' : ''}">
                                            <span>离线</span>
                                        </div>
                                    </label>
                                </div>
                            </div>
                        </div>
                    </details>
                </div>                    
                <div style="margin: 10px 0;">
                    <details>
                        <summary style="cursor: pointer; padding: 5px 0;">面板可见性设置</summary>
                        <div style="margin-left: 20px; margin-top: 10px;">
                            <div class="visibility-options" style="display: flex; gap: 10px; margin-bottom: 15px;">
                                <label class="visibility-option" style="flex: 1; position: relative;">
                                    <input type="radio" name="panelVisibility" value="show" ${WA_JS_Panel.panelVisibility?.mode === 'show' ? 'checked' : ''} style="position: absolute; opacity: 0;">
                                    <div class="option-box ${WA_JS_Panel.panelVisibility?.mode === 'show' ? 'selected' : ''}">
                                        <span>始终显示</span>
                                    </div>
                                </label>
                                <label class="visibility-option" style="flex: 1; position: relative;">
                                    <input type="radio" name="panelVisibility" value="hide" ${WA_JS_Panel.panelVisibility?.mode === 'hide' ? 'checked' : ''} style="position: absolute; opacity: 0;">
                                    <div class="option-box ${WA_JS_Panel.panelVisibility?.mode === 'hide' ? 'selected' : ''}">
                                        <span>点击隐藏</span>
                                    </div>
                                </label>
                                <label class="visibility-option" style="flex: 1; position: relative;">
                                    <input type="radio" name="panelVisibility" value="transparent" ${WA_JS_Panel.panelVisibility?.mode === 'transparent' ? 'checked' : ''} style="position: absolute; opacity: 0;">
                                    <div class="option-box ${WA_JS_Panel.panelVisibility?.mode === 'transparent' ? 'selected' : ''}">
                                        <span>点击透明</span>
                                    </div>
                                </label>
                            </div>
                            <div id="opacitySettings" style="
                                margin: 10px 0;
                                padding: 15px;
                                background: #f7f7f7;
                                border-radius: 8px;
                                display: ${WA_JS_Panel.panelVisibility?.mode === 'transparent' ? 'block' : 'none'};
                            ">
                                <label style="display: block; margin-bottom: 8px; color: #075e54;">透明度设置</label>
                                <div style="display: flex; align-items: center; gap: 10px;">
                                    <input type="range" id="panelOpacity" min="0" max="100" value="${(WA_JS_Panel.panelVisibility?.opacity || 0.4) * 100}"
                                        style="flex: 1; height: 6px; -webkit-appearance: none; background: #ddd; border-radius: 3px; outline: none;">
                                    <span id="opacityValue" style="min-width: 45px; text-align: right; color: #666;">${Math.round((WA_JS_Panel.panelVisibility?.opacity || 0.4) * 100)}%</span>
                                </div>
                            </div>
                        </div>
                    </details>
                </div>
                <div style="margin: 10px 0;">
                    <details>
                        <summary style="cursor: pointer; padding: 5px 0;">搜索设置</summary>
                        <div style="margin-left: 20px;">
                            <div style="margin: 5px 0;">
                                <label style="display: flex; align-items: center; gap: 8px;">
                                    <span>搜索消息数量限制：</span>
                                    <input type="number" id="searchMessageLimit" value="${WA_JS_Panel.searchMessageLimit}" min="1" max="500" style="
                                        width: 60px;
                                        padding: 5px;
                                        border: 1px solid #ddd;
                                        border-radius: 4px;
                                        font-size: 14px;">
                                    <span style="font-size: 12px; color: #666;">（1-500条）</span>
                                </label>
                            </div>
                            <div style="margin: 5px 0;">
                                <label style="display: flex; align-items: center; gap: 8px;">
                                    <span>搜索并发数：</span>
                                    <input type="number" id="searchConcurrentLimit" value="${WA_JS_Panel.searchConcurrentLimit}" min="1" max="20" style="
                                        width: 60px;
                                        padding: 5px;
                                        border: 1px solid #ddd;
                                        border-radius: 4px;
                                        font-size: 14px;">
                                    <span style="font-size: 12px; color: #666;">（1-20个）</span>
                                </label>
                            </div>
                            <div style="margin: 5px 0;">
                                <label style="display: flex; align-items: center; gap: 8px;">
                                    <span>搜索方式：</span>
                                    <select id="searchMethod" style="
                                        padding: 5px;
                                        border: 1px solid #ddd;
                                        border-radius: 4px;
                                        width: 160px;
                                        font-size: 14px;
                                        background-color: var(--background-default);
                                        color: var(--text-primary);">
                                        <option value="1">常规搜索</option>
                                        <option value="2">智能定位搜索</option>
                                    </select>
                                </label>
                            </div>
                        </div>
                    </details>
                </div>                           
                <div style="margin: 10px 0;">
                    <details>
                        <summary style="cursor: pointer; padding: 5px 0;">WhatsApp 限制设置</summary>
                        <div style="margin-left: 20px;">
                            <div style="margin: 5px 0;">
                                <label style="display: flex; align-items: center; gap: 8px;">
                                    <span>媒体上传限制 (MB)：</span>
                                    <input type="number" id="maxMediaSize" value="${(WA_JS_Panel.wppLimits?.maxMediaSize || 16777216) / 1024 / 1024}" min="1" max="70" style="
                                        width: 60px;
                                        padding: 5px;
                                        border: 1px solid #ddd;
                                        border-radius: 4px;
                                        font-size: 14px;">
                                    <span style="font-size: 12px; color: #666;">（1-70MB）</span>
                                </label>
                            </div>
                            <div style="margin: 5px 0;">
                                <label style="display: flex; align-items: center; gap: 8px;">
                                    <span>文件上传限制 (MB)：</span>
                                    <input type="number" id="maxFileSize" value="${(WA_JS_Panel.wppLimits?.maxFileSize || 104857600) / 1024 / 1024}" min="1" max="1024" style="
                                        width: 60px;
                                        padding: 5px;
                                        border: 1px solid #ddd;
                                        border-radius: 4px;
                                        font-size: 14px;">
                                    <span style="font-size: 12px; color: #666;">（1-1024MB）</span>
                                </label>
                            </div>
                            <div style="margin: 5px 0;">
                                <label style="display: flex; align-items: center; gap: 8px;">
                                    <span>最大分享联系人数：</span>
                                    <input type="number" id="maxShare" value="${WA_JS_Panel.wppLimits?.maxShare || 100}" min="1" max="100" style="
                                        width: 60px;
                                        padding: 5px;
                                        border: 1px solid #ddd;
                                        border-radius: 4px;
                                        font-size: 14px;">
                                    <span style="font-size: 12px; color: #666;">（1-100）</span>
                                </label>
                            </div>
                            <div style="margin: 5px 0;">
                                <label style="display: flex; align-items: center; gap: 8px;">
                                    <span>状态视频最大时长 (秒)：</span>
                                    <input type="number" id="statusVideoMaxDuration" value="${WA_JS_Panel.wppLimits?.statusVideoMaxDuration || 30}" min="1" max="300" style="
                                        width: 60px;
                                        padding: 5px;
                                        border: 1px solid #ddd;
                                        border-radius: 4px;
                                        font-size: 14px;">
                                    <span style="font-size: 12px; color: #666;">（1-300秒）</span>
                                </label>
                            </div>
                            <div style="margin: 5px 0;">
                                <label style="display: flex; align-items: center; gap: 8px;">
                                    <input type="checkbox" id="unlimitedPin" ${WA_JS_Panel.wppLimits?.unlimitedPin ? 'checked' : ''}>
                                    <span>取消置顶会话数量限制</span>
                                </label>
                            </div>
                        </div>
                    </details>
                </div>
                <div style="margin: 10px 0;">
                    <details>
                        <summary style="cursor: pointer; padding: 5px 0;">测试版功能</summary>
                        <div style="margin-left: 20px; margin-top: 10px;">
                            <div style="margin: 5px 0;">
                                <p style="font-size: 13px; color: #666; margin-bottom: 10px;">加入或退出WhatsApp Web测试版，可能会获得更多新功能。</p>
                                <div style="display: flex; gap: 8px; margin-top: 10px;">
                                    <button id="joinWebBeta" style="
                                        padding: 8px 12px;
                                        background: #25d366;
                                        color: white;
                                        border: none;
                                        border-radius: 4px;
                                        cursor: pointer;
                                        font-size: 14px;">加入测试版</button>
                                    <button id="leaveWebBeta" style="
                                        padding: 8px 12px;
                                        background: #f44336;
                                        color: white;
                                        border: none;
                                        border-radius: 4px;
                                        cursor: pointer;
                                        font-size: 14px;">退出测试版</button>
                                </div>
                            </div>
                        </div>
                    </details>
                </div>
                <div style="margin: 10px 0;">
                    <details>
                        <summary style="cursor: pointer; padding: 5px 0;">主题设置</summary>
                        <div style="margin-left: 20px; margin-top: 10px;">
                            <div class="theme-options">
                                <label class="theme-option">
                                    <input type="radio" name="themeMode" value="system" ${WA_JS_Panel.themeMode === 'system' ? 'checked' : ''}>
                                    <div class="option-box ${WA_JS_Panel.themeMode === 'system' ? 'selected' : ''}">
                                        <span>跟随系统</span>
                                    </div>
                                </label>
                                <label class="theme-option">
                                    <input type="radio" name="themeMode" value="light" ${WA_JS_Panel.themeMode === 'light' ? 'checked' : ''}>
                                    <div class="option-box ${WA_JS_Panel.themeMode === 'light' ? 'selected' : ''}">
                                        <span>浅色</span>
                                    </div>
                                </label>
                                <label class="theme-option">
                                    <input type="radio" name="themeMode" value="dark" ${WA_JS_Panel.themeMode === 'dark' ? 'checked' : ''}>
                                    <div class="option-box ${WA_JS_Panel.themeMode === 'dark' ? 'selected' : ''}">
                                        <span>深色</span>
                                    </div>
                                </label>
                            </div>
                        </div>
                    </details>
                </div>
                <details id="businessProfileSection" style="display:none; margin-top: 18px;">
                    <summary class="profile-section-title" style="font-weight:bold;margin-bottom:8px;cursor:pointer;">商业信息</summary>
                    <div>
                        <div class="profile-row"><span>企业描述</span><span id="bizDesc"></span><button id="editBizDescBtn" class="profile-edit-btn">编辑</button></div>
                        <div class="profile-row"><span>行业分类</span><span id="bizCategory"></span><button id="editBizCategoryBtn" class="profile-edit-btn">编辑</button></div>
                        <div class="profile-row"><span>地址</span><span id="bizAddress"></span><button id="editBizAddressBtn" class="profile-edit-btn">编辑</button></div>
                        <div class="profile-row"><span>邮箱</span><span id="bizEmail"></span><button id="editBizEmailBtn" class="profile-edit-btn">编辑</button></div>
                        <div class="profile-row"><span>网站</span><span id="bizWebsite"></span><button id="editBizWebsiteBtn" class="profile-edit-btn">编辑</button></div>
                        <div class="profile-row"><span>营业时间</span><span id="bizHours"></span><button id="editBizHoursBtn" class="profile-edit-btn">编辑</button></div>
                        </div>
                    </details>             
                <div style="margin: 10px 0;">
                    <details>
                        <summary style="cursor: pointer; padding: 5px 0;">高级设置</summary>
                        <div style="margin-left: 20px; margin-top: 10px;">
                            <label style="display: flex; align-items: center; gap: 8px;">
                                <input type="checkbox" id="autoTypingDelay" ${WA_JS_Panel.autoDelayConfig?.enabled !== false ? 'checked' : ''}>
                                <span>根据字数自动计算输入延迟</span>
                            </label>
                            <p style="font-size: 12px; color: #666; margin-left: 26px;">
                                开启后，"输入中延迟"将根据消息长度、复杂度和随机性动态调整，更符合真人输入习惯。
                            </p>
                            <label style="display:flex;align-items:center;gap:6px;margin-top:6px;margin-left:26px;">
                                <span>输入速度(wpm):</span>
                                <input type="number" id="autoTypingSpeed" value="${WA_JS_Panel.autoDelayConfig?.speed || 60}" min="30" max="120" style="width:60px;">
                            </label>
                        </div>
                    </details>
                </div>
                <div style="margin: 10px 0; display: flex; gap: 12px; align-items: center;">
                    <button id="isAuthenticated">检查认证</button>
                    <button id="logout">登出</button>
                    <button id="openExportChatModal">导出聊天</button>
                </div>
            `;
            
            // 添加到面板
            WA_JS_Panel.addFunctionToPanel('general', htmlContent);

            // 等待DOM加载完成
            await Promise.all([
                this.waitForElement('#enableLinkPreview'),
                this.waitForElement('#searchMessageLimit'),
                this.waitForElement('#enableVoiceTranscription'),
                this.waitForElement('#openaiApiKey'),
                this.waitForElement('#isAuthenticated'),
                this.waitForElement('#logout'),
                this.waitForElement('#searchMethod'),
                this.waitForElement('#keepAliveEnabled'),
                this.waitForElement('input[name="presenceStatus"]'),
                this.waitForElement('#joinWebBeta'),
                this.waitForElement('#leaveWebBeta'),
                this.waitForElement('#panelOpacity'),
                this.waitForElement('input[name="themeMode"]')
            ]);

            document.getElementById('searchMethod').value = searchMethod;

            // 绑定事件
            await this.bindEvents();
            // 个人资料加载和事件绑定
            await this.loadProfileData();
            this.bindProfileEvents();
            // 商业信息加载
            await this.loadBusinessProfileData();
            this.bindBusinessProfileEvents();

            // 应用初始设置
            if (panelVisibilityConfig) {
                this.updateAutoHideListener(true);
            }

            // 初始化主按钮图标
            setTimeout(async () => {
                await this.updateMainButtonIcon();
            }, 1000);
            
            console.log("GeneralFunctions module fully loaded");
            return true;
        } catch (error) {
            console.error("Error initializing GeneralFunctions:", error);
            return false;
        }
    },

    // 保存链接预览设置方法
    saveLinkPreviewConfig: async function(value) {
        try {
            await this.IDBHelper.save('chatData', {
                id: 'linkPreviewConfig',
                value: value
            });
        } catch (error) {
            console.error('保存链接预览设置失败:', error);
            WA_JS_Panel.showToast('设置保存失败');
        }
    },

    // 加载链接预览设置方法
    loadLinkPreviewConfig: async function() {
        try {
            const config = await this.IDBHelper.get('chatData', 'linkPreviewConfig');
            return config ? config.value : true; // 默认启用链接预览
        } catch {
            return true;
        }
    },

    // 保存头像按钮设置方法
    saveAvatarButtonConfig: async function(value) {
        try {
            await this.IDBHelper.save('chatData', {
                id: 'avatarButtonConfig',
                value: value
            });
        } catch (error) {
            console.error('保存头像按钮设置失败:', error);
            WA_JS_Panel.showToast('设置保存失败');
        }
    },

    // 加载头像按钮设置方法
    loadAvatarButtonConfig: async function() {
        try {
            const config = await this.IDBHelper.get('chatData', 'avatarButtonConfig');
            return config ? config.value : true; // 默认启用头像按钮
        } catch {
            return true;
        }
    },

    // 保存搜索方法设置
    saveSearchMethod: async function(value) {
        try {
            await this.IDBHelper.save('chatData', {
                id: 'searchMethod',
                value: value
            });
        } catch (error) {
            console.error('保存搜索方法设置失败:', error);
            WA_JS_Panel.showToast('设置保存失败');
        }
    },

    // 加载搜索方法设置
    loadSearchMethod: async function() {
        try {
            const config = await this.IDBHelper.get('chatData', 'searchMethod');
            return config ? config.value : '1'; // 默认返回常规搜索
        } catch {
            return '1';
        }
    },


    // 等待元素加载的辅助方法
    waitForElement: function(selector) {
        return new Promise(resolve => {
            if (document.querySelector(selector)) {
                return resolve(document.querySelector(selector));
            }

            const observer = new MutationObserver(mutations => {
                if (document.querySelector(selector)) {
                    observer.disconnect();
                    resolve(document.querySelector(selector));
                }
            });

            observer.observe(document.body, {
                childList: true,
                subtree: true
            });
        });
    },

    bindEvents: function() {
        // 先移除事件监听器，防止重复添加
        const clearEvents = () => {
            const elements = [
                'openaiApiKey',
                'enableVoiceTranscription',
                'enableLinkPreview',
                'searchMessageLimit',
                'searchConcurrentLimit',
                'testButton1',
                'testButton2',
                'verifyAuth',
                'logoutButton',
                'maxMediaSize',
                'maxFileSize',
                'maxShare',
                'statusVideoMaxDuration',
                'unlimitedPin',
                'raidMode',
                'raidCount'
            ];
            
            elements.forEach(id => {
                const element = document.getElementById(id);
                if (element) {
                    element.removeEventListener('change', this);
                    element.removeEventListener('click', this);
                    element.removeEventListener('input', this);
                }
            });
            
            // 移除特定的事件监听
            const presenceRadios = document.querySelectorAll('input[name="presenceStatus"]');
            presenceRadios.forEach(radio => radio.removeEventListener('change', this.handlePresenceChange));
            
            const panelVisibilityRadios = document.querySelectorAll('input[name="panelVisibility"]');
            panelVisibilityRadios.forEach(radio => radio.removeEventListener('change', this.handlePanelVisibilityChange));
            
            const keepAliveCheckbox = document.getElementById('keepAliveEnabled');
            if (keepAliveCheckbox) {
                keepAliveCheckbox.removeEventListener('change', this.handleKeepAliveChange);
            }
            
            const themeRadios = document.querySelectorAll('input[name="themeMode"]');
            themeRadios.forEach(radio => radio.removeEventListener('change', this.handleThemeChange));
        };
        
        clearEvents();
        
        // API Key保存
        const apiKeyInput = document.getElementById('openaiApiKey');
        if (apiKeyInput) {
            apiKeyInput.addEventListener('change', async (e) => {
                WA_JS_Panel.openaiApiKey = e.target.value;
                await this.saveTranscriptionConfig({
                    apiKey: e.target.value,
                    enabled: WA_JS_Panel.transcriptionEnabled
                });
            });
        }
        
        // 启用/禁用语音转录
        const transcriptionCheckbox = document.getElementById('enableVoiceTranscription');
        if (transcriptionCheckbox) {
            transcriptionCheckbox.addEventListener('change', async (e) => {
                WA_JS_Panel.transcriptionEnabled = e.target.checked;
                await this.saveTranscriptionConfig({
                    apiKey: WA_JS_Panel.openaiApiKey,
                    enabled: e.target.checked
                });
                
                if (e.target.checked) {
                    await this.initTranscriptionButton();
                } else {
                    this.removeTranscriptionButton();
                }
            });
        }
        
        // 启用/禁用链接预览
        const linkPreviewCheckbox = document.getElementById('enableLinkPreview');
        if (linkPreviewCheckbox) {
            linkPreviewCheckbox.addEventListener('change', async (e) => {
                WA_JS_Panel.linkPreviewEnabled = e.target.checked;
                await this.saveLinkPreviewConfig(e.target.checked);
            });
        }
        
        // 启用/禁用头像按钮
        const avatarButtonCheckbox = document.getElementById('enableAvatarButton');
        if (avatarButtonCheckbox) {
            avatarButtonCheckbox.addEventListener('change', async (e) => {
                WA_JS_Panel.avatarButtonEnabled = e.target.checked;
                await this.saveAvatarButtonConfig(e.target.checked);
                await this.updateMainButtonIcon();
            });
        }
        
        // 搜索限制设置
        const searchLimitInput = document.getElementById('searchMessageLimit');
        if (searchLimitInput) {
            searchLimitInput.addEventListener('change', async (e) => {
                const value = parseInt(e.target.value, 10);
                if (!isNaN(value) && value > 0) {
                    WA_JS_Panel.searchMessageLimit = value;
                    await this.saveSearchLimit(value);
                }
            });
        }
        
        const concurrentLimitInput = document.getElementById('searchConcurrentLimit');
        if (concurrentLimitInput) {
            concurrentLimitInput.addEventListener('change', async (e) => {
                const value = parseInt(e.target.value, 10);
                if (!isNaN(value) && value > 0 && value <= 10) {
                    WA_JS_Panel.searchConcurrentLimit = value;
                    await this.saveConcurrentLimit(value);
                }
            });
        }
        
        // 测试按钮
        const testButton1 = document.getElementById('testButton1');
        if (testButton1) {
            testButton1.addEventListener('click', () => {
                console.log('测试按钮1已点击');
                alert('测试按钮1已点击');
            });
        }
        
        const testButton2 = document.getElementById('testButton2');
        if (testButton2) {
            testButton2.addEventListener('click', () => {
                console.log('测试按钮2已点击');
                alert('测试按钮2已点击');
            });
        }
        
        // 验证和登出按钮
        const verifyButton = document.getElementById('verifyAuth');
        if (verifyButton) {
            verifyButton.addEventListener('click', async () => {
                const isAuth = await this.isAuthenticated();
                alert(isAuth ? '已认证' : '未认证');
            });
        }
        
        const logoutButton = document.getElementById('logout');
        if (logoutButton) {
            logoutButton.addEventListener('click', () => {
                if (confirm('确定要登出吗?')) {
                    this.logout();
                }
            });
        }
        
        // WhatsApp限制设置
        if (window.WPP && window.WPP.conn && typeof window.WPP.conn.setLimit === 'function' && window.WPP.conn.ServerProps) {
            const maxMediaSizeInput = document.getElementById('maxMediaSize');
            if (maxMediaSizeInput) {
                maxMediaSizeInput.addEventListener('change', (e) => {
                    const valueMB = parseFloat(e.target.value);
                    if (!isNaN(valueMB) && valueMB > 0) {
                        const valueBytes = Math.round(valueMB * 1024 * 1024);
                        WPP.conn.setLimit('maxMediaSize', valueBytes);
                        this.saveWppLimits({
                            ...WA_JS_Panel.wppLimits,
                            maxMediaSize: valueBytes
                        });
                    }
                });
            }
            const maxFileSizeInput = document.getElementById('maxFileSize');
            if (maxFileSizeInput) {
                maxFileSizeInput.addEventListener('change', (e) => {
                    const valueMB = parseFloat(e.target.value);
                    if (!isNaN(valueMB) && valueMB > 0) {
                        const valueBytes = Math.round(valueMB * 1024 * 1024);
                        WPP.conn.setLimit('maxFileSize', valueBytes);
                        this.saveWppLimits({
                            ...WA_JS_Panel.wppLimits,
                            maxFileSize: valueBytes
                        });
                    }
                });
            }
            const maxShareInput = document.getElementById('maxShare');
            if (maxShareInput) {
                maxShareInput.addEventListener('change', (e) => {
                    const value = parseInt(e.target.value, 10);
                    if (!isNaN(value) && value > 0) {
                        WPP.conn.setLimit('maxShare', value);
                        this.saveWppLimits({
                            ...WA_JS_Panel.wppLimits,
                            maxShare: value
                        });
                    }
                });
            }
            const statusVideoMaxDurationInput = document.getElementById('statusVideoMaxDuration');
            if (statusVideoMaxDurationInput) {
                statusVideoMaxDurationInput.addEventListener('change', (e) => {
                    const value = parseInt(e.target.value, 10);
                    if (!isNaN(value) && value > 0) {
                        WPP.conn.setLimit('statusVideoMaxDuration', value);
                        this.saveWppLimits({
                            ...WA_JS_Panel.wppLimits,
                            statusVideoMaxDuration: value
                        });
                    }
                });
            }
        } else {
            // 不支持 ServerProps，禁用部分功能
            const serverPropsLimitInputs = ['maxMediaSize', 'statusVideoMaxDuration'];
            serverPropsLimitInputs.forEach(id => {
                const el = document.getElementById(id);
                if (el) {
                    el.disabled = true;
                }
            });
            
            // maxFileSize 和 maxShare 仍然可用，无需 ServerProps
            const alwaysAvailableInputs = ['maxFileSize', 'maxShare'];
            alwaysAvailableInputs.forEach(id => {
                const el = document.getElementById(id);
                if (el) {
                    el.disabled = false;
                    if (id === 'maxFileSize') {
                        el.addEventListener('change', (e) => {
                            const value = parseInt(e.target.value, 10);
                            if (!isNaN(value) && value > 0) {
                                WPP.conn.setLimit('maxFileSize', value);
                                this.saveWppLimits({
                                    ...WA_JS_Panel.wppLimits,
                                    maxFileSize: value
                                });
                            }
                        });
                    } else if (id === 'maxShare') {
                        el.addEventListener('change', (e) => {
                            const value = parseInt(e.target.value, 10);
                            if (!isNaN(value) && value > 0) {
                                WPP.conn.setLimit('maxShare', value);
                                this.saveWppLimits({
                                    ...WA_JS_Panel.wppLimits,
                                    maxShare: value
                                });
                            }
                        });
                    }
                }
            });
            
            // 只提示一次，说明部分功能不可用
            if (!window.__wa_limit_warned) {
                window.__wa_limit_warned = true;
                if (typeof WA_JS_Panel !== 'undefined' && WA_JS_Panel.showToast) {
                    WA_JS_Panel.showToast('部分 WPP 限制功能不可用（maxMediaSize, statusVideoMaxDuration）');
                } else {
                    console.warn('部分 WPP 限制功能不可用（maxMediaSize, statusVideoMaxDuration）');
                }
            }
        }
        // unlimitedPin 始终可用
        const unlimitedPinCheckbox = document.getElementById('unlimitedPin');
        if (unlimitedPinCheckbox) {
            unlimitedPinCheckbox.disabled = false;
            unlimitedPinCheckbox.addEventListener('change', (e) => {
                if (window.WPP && window.WPP.conn && typeof window.WPP.conn.setLimit === 'function') {
                    WPP.conn.setLimit('unlimitedPin', e.target.checked);
                    // 更新wppLimits对象
                    WA_JS_Panel.wppLimits = {
                        ...WA_JS_Panel.wppLimits,
                        unlimitedPin: e.target.checked
                    };
                    // 保存到存储
                    this.saveWppLimits({
                        ...WA_JS_Panel.wppLimits,
                        unlimitedPin: e.target.checked
                    });
                } else {
                    if (typeof WA_JS_Panel !== 'undefined' && WA_JS_Panel.showToast) {
                        WA_JS_Panel.showToast('WPP 连接未初始化，无法设置取消置顶限制');
                    } else {
                        alert('WPP 连接未初始化，无法设置取消置顶限制');
                    }
                }
            });
            // 页面加载时如果已勾选，自动初始化unlimitedPin
            if (unlimitedPinCheckbox.checked) {
                if (window.WPP && window.WPP.conn && typeof window.WPP.conn.setLimit === 'function') {
                    WPP.conn.setLimit('unlimitedPin', true);
                    WA_JS_Panel.wppLimits = {
                        ...WA_JS_Panel.wppLimits,
                        unlimitedPin: true
                    };
                    this.saveWppLimits({
                        ...WA_JS_Panel.wppLimits,
                        unlimitedPin: true
                    });
                }
            }
        }
        
        // 在线状态设置
        const handlePresenceChange = async (e) => {
            let available;
            if (e.target.value === 'available') {
                    available = true;
            } else if (e.target.value === 'unavailable') {
                    available = false;
                } else {
                available = undefined;
                }
                
                try {
                    if (window.WPP && window.WPP.conn) {
                        if (available === true && typeof window.WPP.conn.markAvailable === 'function') {
                            await WPP.conn.markAvailable();
                        } else if (available === false && typeof window.WPP.conn.markUnavailable === 'function') {
                            await WPP.conn.markUnavailable();
                    }
                }
                
                await this.savePresenceConfig({
                    ...WA_JS_Panel.presenceConfig,
                    available
                });
                
                WA_JS_Panel.presenceConfig = {
                    ...(WA_JS_Panel.presenceConfig || {}),
                    available
                };
                
                // 更新选项框样式
                const presenceOptions = document.querySelectorAll('.presence-option .option-box');
                presenceOptions.forEach(box => box.classList.remove('selected'));
                e.target.nextElementSibling.classList.add('selected');
                
                } catch (error) {
                console.error('Error setting presence:', error);
                alert('设置在线状态失败: ' + error.message);
            }
        };
        
        const presenceRadios = document.querySelectorAll('input[name="presenceStatus"]');
        presenceRadios.forEach(radio => {
            radio.addEventListener('change', handlePresenceChange);
        });
        
        const handleKeepAliveChange = async (e) => {
            const keepAlive = e.target.checked;
            
            try {
                let result;
                if (window.WPP && window.WPP.conn && typeof window.WPP.conn.setKeepAlive === 'function') {
                    result = await WPP.conn.setKeepAlive(keepAlive);
                    // 仅在勾选启用时输出状态确认日志
                    if (keepAlive) {
                        const confirmed = (result === undefined) ? true : !!result;
                        console.log(`[KeepAlive] await WPP.conn.setKeepAlive(${keepAlive}) =>`, confirmed);
                    }
                }
                
                await this.savePresenceConfig({
                    ...WA_JS_Panel.presenceConfig,
                    keepAlive
                });
                
                WA_JS_Panel.presenceConfig = {
                    ...(WA_JS_Panel.presenceConfig || {}),
                    keepAlive
                };
                
                return result;
            } catch (error) {
                console.error('Error setting keepAlive:', error);
                alert('设置连接保持失败: ' + error.message);
                e.target.checked = !keepAlive; // 还原复选框状态
            }
        };
        
        const keepAliveCheckbox = document.getElementById('keepAliveEnabled');
        if (keepAliveCheckbox) {
            keepAliveCheckbox.addEventListener('change', handleKeepAliveChange);
        }
        
        // 面板可见性设置
        const handlePanelVisibilityChange = async (e) => {
            const mode = e.target.value;
            let opacity = WA_JS_Panel.panelVisibility?.opacity || 0.4;
            
            // 更新全局设置
            WA_JS_Panel.panelVisibility = { mode, opacity };
            
            // 保存设置
            await this.savePanelVisibilityConfig(WA_JS_Panel.panelVisibility);
            
            // 应用设置 
            if (typeof WA_JS_Panel.updatePanelVisibility === 'function') {
                WA_JS_Panel.updatePanelVisibility();
            }
            
            // 显示/隐藏透明度设置
            const opacitySettings = document.getElementById('opacitySettings');
            if (opacitySettings) {
                opacitySettings.style.display = mode === 'transparent' ? 'block' : 'none';
            }
            
            // 更新选项框样式
            const visibilityOptions = document.querySelectorAll('.visibility-option .option-box');
            visibilityOptions.forEach(box => box.classList.remove('selected'));
            e.target.nextElementSibling.classList.add('selected');
        };
        
        const panelVisibilityRadios = document.querySelectorAll('input[name="panelVisibility"]');
        panelVisibilityRadios.forEach(radio => {
            radio.addEventListener('change', handlePanelVisibilityChange);
        });
        
        // 透明度滑块
        const opacitySlider = document.getElementById('panelOpacity');
        if (opacitySlider) {
            opacitySlider.addEventListener('input', (e) => {
                const value = parseInt(e.target.value, 10);
                const opacity = value / 100;
                
                // 更新显示的百分比值
                const opacityValue = document.getElementById('opacityValue');
                if (opacityValue) {
                    opacityValue.textContent = `${value}%`;
                }
                
                // 更新全局设置
                WA_JS_Panel.panelVisibility = { 
                    ...WA_JS_Panel.panelVisibility,
                    opacity 
                };
                
                // 应用设置
                if (typeof WA_JS_Panel.updatePanelVisibility === 'function') {
                    WA_JS_Panel.updatePanelVisibility();
                }
                
                // 防抖保存设置
                clearTimeout(this.opacityDebounce);
                this.opacityDebounce = setTimeout(() => {
                    this.savePanelVisibilityConfig(WA_JS_Panel.panelVisibility);
                }, 300);
            });
        }
        
        // 主题设置
        const handleThemeChange = (e) => {
            const theme = e.target.value;
            localStorage.setItem('wa-panel-theme', theme);
            
            // 触发自定义事件通知其他组件更新主题
            document.dispatchEvent(new CustomEvent('wa-theme-changed', { 
                detail: { theme }
            }));
            
            // 应用主题到body
            if (typeof WA_JS_Panel.applyTheme === 'function') {
                WA_JS_Panel.applyTheme(theme);
            }
            
            // 更新选项框样式
            const themeOptions = document.querySelectorAll('.theme-option .option-box');
            themeOptions.forEach(box => box.classList.remove('selected'));
            e.target.nextElementSibling.classList.add('selected');
        };
        
        const themeRadios = document.querySelectorAll('input[name="themeMode"]');
        themeRadios.forEach(radio => {
            radio.addEventListener('change', handleThemeChange);
        });
        
        // 测试版功能按钮
        const joinWebBetaButton = document.getElementById('joinWebBeta');
        const leaveWebBetaButton = document.getElementById('leaveWebBeta');
        
        if (joinWebBetaButton) {
            joinWebBetaButton.addEventListener('click', async () => {
                try {
                    if (window.WPP && window.WPP.conn && typeof window.WPP.conn.joinWebBeta === 'function') {
                        await WPP.conn.joinWebBeta(true);
                        WA_JS_Panel.showToast('已成功加入测试版');
                    } else {
                        WA_JS_Panel.showToast('无法加入测试版：WPP 连接未初始化');
                    }
                } catch (error) {
                    console.error('加入测试版失败:', error);
                    WA_JS_Panel.showToast('加入测试版失败: ' + error.message);
                }
            });
        }
        
        if (leaveWebBetaButton) {
            leaveWebBetaButton.addEventListener('click', async () => {
                try {
                    if (window.WPP && window.WPP.conn && typeof window.WPP.conn.joinWebBeta === 'function') {
                        await WPP.conn.joinWebBeta(false);
                        WA_JS_Panel.showToast('已成功退出测试版');
                    } else {
                        WA_JS_Panel.showToast('无法退出测试版：WPP 连接未初始化');
                    }
                } catch (error) {
                    console.error('退出测试版失败:', error);
                    WA_JS_Panel.showToast('退出测试版失败: ' + error.message);
                }
            });
        }
        
        // 炸群模式设置
        const raidModeCheckbox = document.getElementById('raidMode');
        const raidCountInput = document.getElementById('raidCount');
        const raidCountHint = document.getElementById('raidCountHint');
        
        if (raidModeCheckbox && raidCountInput && raidCountHint) {
            raidModeCheckbox.addEventListener('change', (e) => {
                const isChecked = e.target.checked;
                raidCountInput.style.display = isChecked ? 'inline-block' : 'none';
                raidCountHint.style.display = isChecked ? 'inline-block' : 'none';
                
                // 通知其他组件
            if (isChecked) {
                    const count = parseInt(raidCountInput.value, 10);
                    WA_JS_Panel.raidMode = { enabled: true, count };
                    console.log(`已启用炸群模式，次数: ${count}`);
            } else {
                    WA_JS_Panel.raidMode = { enabled: false };
                    console.log('已禁用炸群模式');
                }
            });
            
            raidCountInput.addEventListener('change', (e) => {
                const count = parseInt(e.target.value, 10);
                if (!isNaN(count) && count > 0) {
                    if (raidModeCheckbox.checked) {
                        WA_JS_Panel.raidMode = { enabled: true, count };
                        console.log(`炸群模式次数已更新为: ${count}`);
                    }
                }
            });
            
            // 初始状态
            raidCountInput.style.display = 'none';
            raidCountHint.style.display = 'none';
        }
        
        // 增强输入框设置
        const enhancedInputToggle = document.getElementById('enhancedInputToggle');
        if (enhancedInputToggle) {
            // 从localStorage读取保存的状态
            const savedState = localStorage.getItem('enhancedInputEnabled');
            const isEnabled = savedState === 'true';
            
            // 设置复选框状态
            enhancedInputToggle.checked = isEnabled;
            
            // 全局标记防止重复启用
            let autoEnableCompleted = false;
            
            // 自动启用增强输入功能的智能检测机制
            const tryEnableEnhancedInput = (retryCount = 0) => {
                if (autoEnableCompleted) {
                    console.log('⏹️ 增强输入已完成自动启用，跳过重复检测');
                    return;
                }
                
                const maxRetries = 8; // 减少到8次重试
                // 动态调整重试间隔：前几次较短，后面较长
                const getRetryInterval = (count) => {
                    if (count < 3) return 300; // 前3次300ms
                    if (count < 6) return 500; // 中间3次500ms  
                    return 800; // 最后2次800ms
                };
                
                const retryInterval = getRetryInterval(retryCount);
                
                // 减少日志噪音，只在关键时刻记录
                if (retryCount === 0 || retryCount === maxRetries - 1) {
                    console.log(`尝试启用增强输入框，第${retryCount + 1}次`);
                }
                
                // 检测增强输入是否完全就绪（函数存在且容器已创建）
                const isEnhancedInputReady = 
                    typeof ChatFunctions !== 'undefined' && 
                    ChatFunctions.enhancedInput && 
                    typeof ChatFunctions.enhancedInput.toggleEnhancedInput === 'function' &&
                    document.getElementById('enhancedInputContainer') !== null;
                
                if (isEnhancedInputReady) {
                    autoEnableCompleted = true; // 标记完成
                    ChatFunctions.enhancedInput.toggleEnhancedInput(true);
                    
                } else if (retryCount < maxRetries) {
                    // 只在需要调试时显示详细信息
                    if (retryCount === 0) {
                        const missingItems = [];
                        if (typeof ChatFunctions === 'undefined') missingItems.push('ChatFunctions');
                        if (!ChatFunctions?.enhancedInput) missingItems.push('enhancedInput模块');
                        if (typeof ChatFunctions?.enhancedInput?.toggleEnhancedInput !== 'function') missingItems.push('toggleEnhancedInput函数');
                        if (!document.getElementById('enhancedInputContainer')) missingItems.push('enhancedInputContainer容器');
                        
                        console.log(`🔍 等待组件就绪: ${missingItems.join(', ')}`);
                    }
                    
                    setTimeout(() => tryEnableEnhancedInput(retryCount + 1), retryInterval);
                } else {
                    autoEnableCompleted = true; // 即使失败也标记完成，避免无限重试
                    console.warn('⚠️ 增强输入自动启用失败，请手动开启');
                    WA_JS_Panel.showToast('增强输入自动启用失败，请手动开启', 'warning');
                }
            };
            
            // 使用MutationObserver优化容器检测
            const tryEnableWithObserver = () => {
                // 首先尝试直接启用
                if (document.getElementById('enhancedInputContainer')) {
                    tryEnableEnhancedInput();
                    return;
                }
                
                let isEnabled = false; // 标记是否已经成功启用
                let backupTimer = null; // 备用定时器引用
                
                // 如果容器不存在，监听DOM变化
                const observer = new MutationObserver((mutations) => {
                    if (isEnabled) return; // 如果已经启用，不再处理
                    
                    for (const mutation of mutations) {
                        if (mutation.type === 'childList') {
                            for (const node of mutation.addedNodes) {
                                if (node.nodeType === Node.ELEMENT_NODE) {
                                    if (node.id === 'enhancedInputContainer' || 
                                        node.querySelector('#enhancedInputContainer')) {
                                        
                                        isEnabled = true; // 标记为已启用
                                        observer.disconnect(); // 停止监听
                                        
                                        // 取消备用定时器
                                        if (backupTimer) {
                                            clearTimeout(backupTimer);
                                            backupTimer = null;
                                        }
                                        
                                        console.log('🎯 检测到增强输入容器创建，立即启用');
                                        setTimeout(() => tryEnableEnhancedInput(), 100);
                                        return;
                                    }
                                }
                            }
                        }
                    }
                });
                
                // 监听整个文档的DOM变化
                observer.observe(document.body, {
                    childList: true,
                    subtree: true
                });
                
                // 备用方案：如果5秒后还没检测到，停止监听并使用轮询
                backupTimer = setTimeout(() => {
                    if (!isEnabled) { // 只有在未启用时才执行备用方案
                        observer.disconnect();
                        console.log('🔄 切换到轮询检测模式');
                        tryEnableEnhancedInput();
                    }
                }, 5000);
            };
            
            // 如果之前是启用状态，智能启用功能
            if (isEnabled) {
                console.log('🚀 检测到增强输入应为启用状态，开始智能启用');
                setTimeout(() => tryEnableWithObserver(), 1000);
            }
            
            // 添加事件监听器
            enhancedInputToggle.addEventListener('change', (e) => {
                const isChecked = e.target.checked;
                
                // 保存状态到localStorage
                localStorage.setItem('enhancedInputEnabled', isChecked.toString());
                
                // 切换增强输入框功能
                if (typeof ChatFunctions !== 'undefined' && ChatFunctions.enhancedInput) {
                    ChatFunctions.enhancedInput.toggleEnhancedInput(isChecked);
                    console.log(`${isChecked ? '启用' : '禁用'}增强输入框`);
                    WA_JS_Panel.showToast(`增强输入框已${isChecked ? '启用' : '禁用'}`);
                } else {
                    console.warn('ChatFunctions.enhancedInput not available');
                    WA_JS_Panel.showToast('增强输入功能暂时不可用');
                }
            });
            
            const speedInput = document.getElementById('autoTypingSpeed');
            if (speedInput) {
              speedInput.addEventListener('change', async (e) => {
                let speed = parseInt(e.target.value) || 60;
                speed = Math.max(30, Math.min(120, speed));
                e.target.value = speed;
                WA_JS_Panel.autoDelayConfig = { ...WA_JS_Panel.autoDelayConfig, speed };
                await this.saveAutoDelayConfig();
                document.dispatchEvent(new CustomEvent('autoDelaySpeedChanged', { detail: { speed } }));
                // 若已启用自动延迟，立即刷新
                if (window.ChatFunctions && ChatFunctions.updateAutoCalculatedDelay) {
                  ChatFunctions.updateAutoCalculatedDelay();
                }
              });
            };                

        }
        
        // 初始化更新选项框样式
        this.updateOptionBoxes();

        // 头像按钮悬浮显示
        const avatarBox = document.getElementById('profileAvatarBox');
        if (avatarBox) {
            avatarBox.addEventListener('mouseenter', () => {
                document.querySelectorAll('.avatar-float-btn').forEach(btn => btn.style.display = 'block');
            });
            avatarBox.addEventListener('mouseleave', () => {
                document.querySelectorAll('.avatar-float-btn').forEach(btn => btn.style.display = 'none');
            });
        }

        const autoBox = document.getElementById('autoTypingDelay');
        autoBox.addEventListener('change', async (e) => {
            const enabled = e.target.checked;
            WA_JS_Panel.autoDelayConfig = { ...WA_JS_Panel.autoDelayConfig, enabled };
            await this.saveAutoDelayConfig();
          // 关键：派发事件
            document.dispatchEvent(new CustomEvent('autoDelayStateChanged', { detail: { enabled } }));
          // 应用 UI
            this.applyAutoDelayState(enabled);
        });


        // 优化导出聊天内容入口，只保留一个按钮
        const exportHtml = `
            <div id="exportChatModal" style="display:none;position:fixed;right:32px;bottom:32px;width:320px;z-index:9999;background:rgba(255,255,255,0.98);border-radius:14px;box-shadow:0 8px 32px rgba(0,0,0,0.18);padding:18px 16px 12px 16px;transition:all 0.2s;">
                <input type="text" id="exportChatIdInput" placeholder="输入群组或聊天ID" style="width: 220px;margin-bottom:10px;display:block;margin-left:auto;margin-right:auto;">
                <div style="margin-bottom:8px;width:100%;">
                    <label style="font-size:13px;">消息数量：</label>
                    <select id="exportMsgCountType" style="width:120px;">
                        <option value="all">全部</option>
                        <option value="recent">最近N条</option>
                        <option value="unread">全部未读</option>
                        <option value="unreadN">最近N条未读</option>
                        <option value="before">指定ID前N条</option>
                        <option value="after">指定ID后N条</option>
                    </select>
                    <input type="number" id="exportMsgCountInput" min="1" max="10000" value="100" style="width:60px;display:none;">
                    <input type="text" id="exportMsgIdInput" placeholder="消息ID" style="width:120px;display:none;">
                </div>
                <div style="margin-bottom:8px;width:100%;">
                    <label style="font-size:13px;">消息类型：</label>
                    <select id="exportMsgMediaType" style="width:120px;">
                        <option value="all">全部</option>
                        <option value="image">仅图片</option>
                        <option value="video">仅视频</option>
                        <option value="audio">仅音频</option>
                        <option value="document">仅文件</option>
                        <option value="url">仅链接</option>
                    </select>
                </div>
                <div style="margin-bottom:8px;width:100%;">
                    <label style="font-size:13px;">
                        <input type="checkbox" id="exportIncludeMedia" checked style="margin-right:6px;">包含高清媒体
                    </label>
                </div>
                <div style="display:flex;gap:8px;margin-bottom:10px;justify-content:center;">
                    <button id="exportChatPreviewBtn">预览</button>
                    <button id="exportChatHtmlBtn">导出为网页</button>
                    <button id="exportChatPdfBtn">导出为PDF</button>
                </div>
                <div id="exportChatStatus" style="color:#888;font-size:13px;margin-bottom:8px;text-align:center;"></div>
                <button id="closeExportChatModal" style="background:#f44336;color:#fff;padding:4px 18px;border:none;border-radius:4px;font-size:15px;cursor:pointer;position:absolute;top:8px;right:8px;width:28px;height:28px;line-height:20px;">×</button>
            </div>
        `;
        
        // 预览模态框HTML
        const previewModalHtml = `
            <div id="chatPreviewModal" style="display:none;position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.85);z-index:10000;overflow:auto;">
                <div class="preview-modal-content" style="position:relative;background:#fff;margin:10px auto;max-width:1400px;min-height:calc(100vh - 20px);border-radius:8px;box-shadow:0 8px 32px rgba(0,0,0,0.4);">
                    <div class="preview-modal-header" style="position:sticky;top:0;background:#fff;padding:12px 16px;border-bottom:1px solid #e0e0e0;display:flex;justify-content:space-between;align-items:center;border-radius:8px 8px 0 0;z-index:1000;box-shadow:0 2px 8px rgba(0,0,0,0.1);gap:12px;">
                        <div style="display:flex;align-items:center;gap:12px;flex:1;">
                            <h3 style="margin:0;color:#333;font-size:16px;white-space:nowrap;">聊天记录预览</h3>
                            <div style="display:flex;align-items:center;gap:6px;flex:1;max-width:520px;">
                                <input id="previewSearchInput" type="text" placeholder="搜索内容... 回车查找" style="flex:1;min-width:160px;padding:6px 8px;border:1px solid #ccc;border-radius:6px;font-size:14px;">
                                <button id="previewSearchBtn" style="padding:6px 10px;border:none;border-radius:6px;background:#25d366;color:#fff;font-size:14px;cursor:pointer;">查找</button>
                                <button id="previewPrevBtn" title="上一个" style="padding:6px 10px;border:1px solid #ccc;border-radius:6px;background:#fff;color:#333;font-size:14px;cursor:pointer;">↑</button>
                                <button id="previewNextBtn" title="下一个" style="padding:6px 10px;border:1px solid #ccc;border-radius:6px;background:#fff;color:#333;font-size:14px;cursor:pointer;">↓</button>
                                <span id="previewSearchCount" style="font-size:12px;color:#666;min-width:80px;text-align:right;">0/0</span>
                            </div>
                        </div>
                        <button id="closeChatPreviewModal" style="background:#f44336;color:#fff;border:none;border-radius:4px;width:32px;height:32px;cursor:pointer;font-size:18px;line-height:1;transition:background 0.2s;">×</button>
                    </div>
                    <div id="chatPreviewContent" style="padding:0;min-height:400px;background:transparent;border-radius:0 0 8px 8px;overflow:auto;max-height:calc(100vh - 120px);"></div>
                </div>
            </div>
            <style>
                /* 预览模态框基础样式 */
                #chatPreviewModal {
                    backdrop-filter: blur(3px);
                }
                
                /* 关闭按钮悬停效果 */
                #closeChatPreviewModal:hover {
                    background: #d32f2f !important;
                }
                
                /* 预览模态框暗色模式支持 */
                body.dark .preview-modal-content {
                    background: #1a1a1a !important;
                    box-shadow: 0 8px 32px rgba(0,0,0,0.8) !important;
                }
                body.dark .preview-modal-header {
                    background: #1a1a1a !important;
                    border-bottom-color: #333 !important;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.3) !important;
                }
                body.dark .preview-modal-header h3 {
                    color: #eee !important;
                }
                body.dark .preview-modal-header span {
                    background: #333 !important;
                    color: #ccc !important;
                }
                
                /* 预览内容优化 */
                #chatPreviewContent {
                    /* 确保文字可选择 */
                    -webkit-user-select: text !important;
                    -moz-user-select: text !important;
                    -ms-user-select: text !important;
                    user-select: text !important;
                }
                
                /* 滚动条样式优化 */
                #chatPreviewContent::-webkit-scrollbar {
                    width: 8px;
                }
                #chatPreviewContent::-webkit-scrollbar-track {
                    background: #f1f1f1;
                    border-radius: 4px;
                }
                #chatPreviewContent::-webkit-scrollbar-thumb {
                    background: #c1c1c1;
                    border-radius: 4px;
                }
                #chatPreviewContent::-webkit-scrollbar-thumb:hover {
                    background: #a8a8a8;
                }
                
                /* 暗色模式滚动条 */
                body.dark #chatPreviewContent::-webkit-scrollbar-track {
                    background: #2a2a2a;
                }
                body.dark #chatPreviewContent::-webkit-scrollbar-thumb {
                    background: #555;
                }
                body.dark #chatPreviewContent::-webkit-scrollbar-thumb:hover {
                    background: #666;
                }
            </style>
        `;
        
        document.querySelector('#generalFunctions')?.insertAdjacentHTML('beforeend', exportHtml);
        document.body.insertAdjacentHTML('beforeend', previewModalHtml);

        setTimeout(() => {
            const openBtn = document.getElementById('openExportChatModal');
            const modal = document.getElementById('exportChatModal');
            const closeBtn = document.getElementById('closeExportChatModal');
            if (openBtn && modal && closeBtn) {
                openBtn.onclick = () => { modal.style.display = 'block'; };
                closeBtn.onclick = () => { modal.style.display = 'none'; };
            }
            // 数量类型切换
            const countType = document.getElementById('exportMsgCountType');
            const countInput = document.getElementById('exportMsgCountInput');
            const idInput = document.getElementById('exportMsgIdInput');
            if (countType && countInput && idInput) {
                countType.onchange = function() {
                    if (this.value === 'recent' || this.value === 'unreadN') {
                        countInput.style.display = '';
                        idInput.style.display = 'none';
                    } else if (this.value === 'before' || this.value === 'after') {
                        countInput.style.display = '';
                        idInput.style.display = '';
                    } else {
                        countInput.style.display = 'none';
                        idInput.style.display = 'none';
                    }
                };
            }
            // 导出按钮事件
            const previewBtn = document.getElementById('exportChatPreviewBtn');
            const htmlBtn = document.getElementById('exportChatHtmlBtn');
            const pdfBtn = document.getElementById('exportChatPdfBtn');
            const statusDiv = document.getElementById('exportChatStatus');
            const input = document.getElementById('exportChatIdInput');
            const mediaType = document.getElementById('exportMsgMediaType');
            const includeMediaChk = document.getElementById('exportIncludeMedia');
            if (previewBtn && htmlBtn && pdfBtn && input && countType && countInput && idInput && mediaType && includeMediaChk) {
                previewBtn.onclick = () => exportChatHandler('preview');
                htmlBtn.onclick = () => exportChatHandler('html');
                pdfBtn.onclick = () => exportChatHandler('pdf');
            }
            
            // 预览模态框事件
            const previewModal = document.getElementById('chatPreviewModal');
            const closePreviewBtn = document.getElementById('closeChatPreviewModal');
            if (previewModal && closePreviewBtn) {
                const closePreview = () => {
                    previewModal.style.display = 'none';
                    // 移除键盘事件监听
                    document.removeEventListener('keydown', handlePreviewKeydown);
                };
                
                const handlePreviewKeydown = (e) => {
                    if (e.key === 'Escape') {
                        closePreview();
                    }
                };
                
                closePreviewBtn.onclick = closePreview;
                previewModal.onclick = (e) => {
                    if (e.target === previewModal) {
                        closePreview();
                    }
                };
                
                // 添加键盘事件监听
                let keydownListenerAdded = false;
                const observer = new MutationObserver((mutations) => {
                    mutations.forEach((mutation) => {
                        if (mutation.type === 'attributes' && mutation.attributeName === 'style') {
                            const currentDisplay = previewModal.style.display;
                            if (currentDisplay === 'block' && !keydownListenerAdded) {
                                document.addEventListener('keydown', handlePreviewKeydown);
                                keydownListenerAdded = true;
                            } else if (currentDisplay === 'none' && keydownListenerAdded) {
                                document.removeEventListener('keydown', handlePreviewKeydown);
                                keydownListenerAdded = false;
                            }
                        }
                    });
                });
                observer.observe(previewModal, { attributes: true });
            }
            async function exportChatHandler(type) {
                let chatIdInput = input.value.trim();
                if (!chatIdInput) {
                    statusDiv.textContent = '请输入群组或聊天ID或手机号';
                    return;
                }
                // 如果用户输入的是手机号（含+、空格、连字符等），自动转换为 WhatsApp JID
                if (!chatIdInput.includes('@')) {
                    const digits = chatIdInput.replace(/[^0-9]/g, '');
                    if (digits.length >= 6) { // 简单长度检查，避免误判
                        chatIdInput = `${digits}@c.us`;
                    }
                }
                const chatId = chatIdInput;
                // 组装参数
                let params = {};
                const countTypeVal = countType.value;
                if (countTypeVal === 'all') {
                    params.count = -1;
                } else if (countTypeVal === 'recent') {
                    params.count = parseInt(countInput.value) || 100;
                } else if (countTypeVal === 'unread') {
                    params.count = -1;
                    params.onlyUnread = true;
                } else if (countTypeVal === 'unreadN') {
                    params.count = parseInt(countInput.value) || 100;
                    params.onlyUnread = true;
                } else if (countTypeVal === 'before') {
                    params.count = parseInt(countInput.value) || 100;
                    params.direction = 'before';
                    params.id = idInput.value.trim();
                } else if (countTypeVal === 'after') {
                    params.count = parseInt(countInput.value) || 100;
                    params.direction = 'after';
                    params.id = idInput.value.trim();
                }
                // 媒体类型
                const mediaVal = mediaType.value;
                if (mediaVal !== 'all') {
                    params.media = mediaVal;
                }
                params.includeMedia = includeMediaChk.checked;
                if (type === 'preview') {
                    statusDiv.textContent = '正在生成预览，请稍候...';
                    try {
                        await GeneralFunctions.exportChatContent(chatId, type, statusDiv, params);
                        statusDiv.textContent = '预览生成完成';
                        // 关闭导出模态框
                        if (modal) {
                            setTimeout(() => { modal.style.display = 'none'; }, 300);
                        }
                    } catch (e) {
                        statusDiv.textContent = '预览失败：' + (e.message || e);
                    }
                } else {
                    statusDiv.textContent = '正在导出，请稍候...';
                    try {
                        await GeneralFunctions.exportChatContent(chatId, type, statusDiv, params);
                        // 成功后自动关闭模态框
                        if (modal) {
                            setTimeout(() => { modal.style.display = 'none'; }, 600);
                        }
                    } catch (e) {
                        statusDiv.textContent = '导出失败：' + (e.message || e);
                    }
                }
            }
        }, 1200);
        // ... existing code ...
    },

    updateOptionBoxes: function() {
        // 更新主题选项框
        document.querySelectorAll('input[name="themeMode"]').forEach(radio => {
            if (radio.checked) {
                radio.nextElementSibling.classList.add('selected');
            }
        });
        
        // 更新在线状态选项框
        document.querySelectorAll('input[name="presenceStatus"]').forEach(radio => {
            if (radio.checked) {
                radio.nextElementSibling.classList.add('selected');
            }
        });
        
        // 更新面板可见性选项框
        document.querySelectorAll('input[name="panelVisibility"]').forEach(radio => {
            if (radio.checked) {
                radio.nextElementSibling.classList.add('selected');
            }
        });
    },

    saveAutoHideConfig: async function(value) {
        try {
            if (!this.IDBHelper || !this.IDBHelper.save) {
                console.warn("IDBHelper not available or missing save method for auto hide config");
                return;
            }
            await this.IDBHelper.save('chatData', {
                id: 'autoHideConfig',
                value: value
            });
        } catch (error) {
            console.error('保存自动隐藏设置失败:', error);
            WA_JS_Panel.showToast('设置保存失败');
        }
    },

    loadAutoHideConfig: async function() {
        try {
            if (!this.IDBHelper || !this.IDBHelper.get) {
                console.warn("IDBHelper not available or missing get method for auto hide config");
                return false;
            }
            const config = await this.IDBHelper.get('chatData', 'autoHideConfig');
            return config ? config.value : false;
        } catch (error) {
            console.error("Error loading auto hide config:", error);
            return false;
        }
    },

    saveSearchLimit: async function(value) {
        try {
            if (!this.IDBHelper || !this.IDBHelper.save) {
                console.warn("IDBHelper not available or missing save method for search limit");
                return;
            }
            await this.IDBHelper.save('chatData', {
                id: 'searchMessageLimit',
                value: value
            });
        } catch (error) {
            console.error('保存搜索消息数量限制失败:', error);
            WA_JS_Panel.showToast('设置保存失败');
        }
    },

    loadSearchLimit: async function() {
        try {
            if (!this.IDBHelper || !this.IDBHelper.get) {
                console.warn("IDBHelper not available or missing get method for search limit");
                return 30;
            }
            const config = await this.IDBHelper.get('chatData', 'searchMessageLimit');
            return config ? config.value : 30; // 默认返回30
        } catch (error) {
            console.error("Error loading search limit:", error);
            return 30;
        }
    },

    saveConcurrentLimit: async function(value) {
        try {
            if (!this.IDBHelper || !this.IDBHelper.save) {
                console.warn("IDBHelper not available or missing save method for concurrent limit");
                return;
            }
            await this.IDBHelper.save('chatData', {
                id: 'searchConcurrentLimit',
                value: value
            });
        } catch (error) {
            console.error('保存搜索并发数设置失败:', error);
            WA_JS_Panel.showToast('设置保存失败');
        }
    },

    loadConcurrentLimit: async function() {
        try {
            if (!this.IDBHelper || !this.IDBHelper.get) {
                console.warn("IDBHelper not available or missing get method for concurrent limit");
                return 5;
            }
            const config = await this.IDBHelper.get('chatData', 'searchConcurrentLimit');
            return config ? config.value : 5; // 默认返回5
        } catch (error) {
            console.error("Error loading concurrent limit:", error);
            return 5;
        }
    },


    updateAutoHideListener: function(mode) {
        const panel = document.getElementById('wa-js-panel');
        const mainButton = document.getElementById('wa-js-main-button');
        
        // 移除旧的监听器
        if (WA_JS_Panel._autoHideHandler) {
            document.removeEventListener('click', WA_JS_Panel._autoHideHandler);
            WA_JS_Panel._autoHideHandler = null;
        }
        
        if (mode === 'hide' || mode === 'transparent') {
            // 创建新的处理函数
            WA_JS_Panel._autoHideHandler = (event) => {
                if (panel && 
                    panel.style.display === 'block' && 
                    !panel.contains(event.target) && 
                    !mainButton.contains(event.target)) {
                    if (mode === 'hide') {
                        panel.style.display = 'none';
                    } else if (mode === 'transparent') {
                        panel.style.opacity = WA_JS_Panel.panelVisibility.opacity;
                    }
                }
            };
            
            // 添加新的监听器
            document.addEventListener('click', WA_JS_Panel._autoHideHandler);
        }
    },

    loadTranscriptionConfig: async function() {
        try {
            if (!this.IDBHelper || !this.IDBHelper.get) {
                console.warn("IDBHelper not available or missing get method for transcription config");
                return { enabled: false, apiKey: '' };
            }
            const config = await this.IDBHelper.get('chatData', 'transcriptionEnabled');
            const apiKey = await this.IDBHelper.get('chatData', 'openaiApiKey');
            return {
                enabled: config ? config.value : false,
                apiKey: apiKey ? apiKey.value : ''
            };
        } catch (error) {
            console.error("Error loading transcription config:", error);
            return { enabled: false, apiKey: '' };
        }
    },

    saveTranscriptionConfig: async function(enabled, apiKey) {
        try {
            if (!this.IDBHelper || !this.IDBHelper.save) {
                console.warn("IDBHelper not available or missing save method for transcription config");
                return;
            }
            await this.IDBHelper.save('chatData', {
                id: 'transcriptionEnabled',
                value: enabled
            });
            await this.IDBHelper.save('chatData', {
                id: 'openaiApiKey',
                value: apiKey
            });
        } catch (error) {
            console.error('保存语音转录设置失败:', error);
            WA_JS_Panel.showToast('设置保存失败');
        }
    },


    initTranscriptionButton: function() {
        const addTranscribeButton = () => {
            // 选择所有未添加转录按钮的语音消息
            const audioMessages = document.querySelectorAll('div[class="_ak4q"]:not([data-transcribe-button])');
            
            audioMessages.forEach(container => {
                const messageContainer = container.closest('[data-id]');
                if (!messageContainer) return;
                
                const messageId = messageContainer.getAttribute('data-id');
                if (!messageId) return;
    
                container.setAttribute('data-transcribe-button', 'true');
                
                const button = document.createElement('button');
                button.innerHTML = '转录';
                button.className = 'transcribe-button';
                button.style.cssText = `
                    margin-left: 8px;
                    padding: 4px 8px;
                    border-radius: 4px;
                    border: none;
                    background: var(--button-primary-background);
                    color: var(--button-primary-text);
                    cursor: pointer;
                    font-size: 13px;
                    line-height: 1;
                    height: 24px;
                    align-self: center;
                `;
    
                // 创建一个容器来存储转录结果
                const resultContainerKey = `transcription_${messageId}`;
                
                // 添加成功和错误的事件处理器
                const handleTranscribeSuccess = (e) => {
                    if (e.detail.messageId === resultContainerKey) {
                        const transcriptionDiv = document.createElement('div');
                        transcriptionDiv.style.cssText = `
                            margin-top: 8px;
                            padding: 8px;
                            background: var(--background-default-hover);
                            border-radius: 8px;
                            font-size: 14px;
                            color: var(--text-primary);
                            width: 100%;
                        `;
                        transcriptionDiv.textContent = e.detail.text;
                        
                        const messageContainer = container.closest('div[class="_amk6"]');
                        if (messageContainer) {
                            messageContainer.appendChild(transcriptionDiv);
                        }
                        
                        button.innerHTML = '已转录';
                        button.disabled = false;
                        
                        window.removeEventListener('transcribeSuccess', handleTranscribeSuccess);
                        window.removeEventListener('transcribeError', handleTranscribeError);
                    }
                };
    
                const handleTranscribeError = (e) => {
                    if (e.detail.messageId === resultContainerKey) {
                        WA_JS_Panel.showToast('转录失败: ' + e.detail.error);
                        button.innerHTML = '转录';
                        button.disabled = false;
                        
                        window.removeEventListener('transcribeSuccess', handleTranscribeSuccess);
                        window.removeEventListener('transcribeError', handleTranscribeError);
                    }
                };
                
                button.addEventListener('click', async () => {
                    try {
                        button.disabled = true;
                        button.innerHTML = '转录中...';
    
                        // 添加事件监听器
                        window.addEventListener('transcribeSuccess', handleTranscribeSuccess);
                        window.addEventListener('transcribeError', handleTranscribeError);
    
                        // 下载音频
                        const base64Audio = await WPP.chat.downloadMedia(messageId)
                            .then(WPP.util.blobToBase64);
    
                        // 使用 WhisperAPI 进行转录
                        await WhisperAPI.transcribe(base64Audio, WA_JS_Panel.openaiApiKey);
                        
                    } catch (error) {
                        console.error('转录失败:', error);
                        WA_JS_Panel.showToast('转录失败: ' + error.message);
                        button.innerHTML = '转录';
                        button.disabled = false;
                        
                        window.removeEventListener('transcribeSuccess', handleTranscribeSuccess);
                        window.removeEventListener('transcribeError', handleTranscribeError);
                    }
                });
                
                const controlsContainer = container.querySelector('._ak8-');
                if (controlsContainer) {
                    controlsContainer.parentElement.appendChild(button);
                }
            });
        };
        
        const observer = new MutationObserver((mutations) => {
            for (const mutation of mutations) {
                if (mutation.addedNodes.length) {
                    addTranscribeButton();
                }
            }
        });
        
        observer.observe(document.body, {
            childList: true,
            subtree: true
        });
        
        addTranscribeButton();
    },

    isAuthenticated: async function() {
        try {
            const authenticated = await WPP.conn.isAuthenticated();
            WA_JS_Panel.showToast(`认证状态: ${authenticated ? '已认证' : '未认证'}`);
        } catch (error) {
            console.error('检查认证失败:', error);
            WA_JS_Panel.showToast('检查认证失败');
        }
    },

    logout: async function() {
        try {
            await WPP.conn.logout();
            WA_JS_Panel.showToast('登出成功');
        } catch (error) {
            console.error('登出失败:', error);
            WA_JS_Panel.showToast('登出失败');
        }
    },

    saveWppLimits: async function(limits) {
        try {
            if (!this.IDBHelper || !this.IDBHelper.save) {
                console.warn("IDBHelper not available or missing save method for WPP limits");
                return;
            }
            await this.IDBHelper.save('chatData', {
                id: 'wppLimits',
                value: limits
            });
        } catch (error) {
            console.error('保存 WPP 限制设置失败:', error);
            WA_JS_Panel.showToast('设置保存失败');
        }
    },

    loadWppLimits: async function() {
        try {
            if (!this.IDBHelper || !this.IDBHelper.get) {
                console.warn("IDBHelper not available or missing get method for WPP limits");
                return {
                    maxMediaSize: 16777216,
                    maxFileSize: 104857600,
                    maxShare: 100,
                    statusVideoMaxDuration: 30,
                    unlimitedPin: false
                };
            }
            const config = await this.IDBHelper.get('chatData', 'wppLimits');
            return config ? config.value : {
                maxMediaSize: 16777216,
                maxFileSize: 104857600,
                maxShare: 100,
                statusVideoMaxDuration: 30,
                unlimitedPin: false
            };
        } catch (error) {
            console.error("Error loading WPP limits:", error);
            return {
                maxMediaSize: 16777216,
                maxFileSize: 104857600,
                maxShare: 100,
                statusVideoMaxDuration: 30,
                unlimitedPin: false
            };
        }
    },

    // 保存面板可见性配置
    savePanelVisibilityConfig: async function(value) {
        try {
            if (!this.IDBHelper || !this.IDBHelper.save) {
                console.warn("IDBHelper not available or missing save method for panel visibility config");
                return;
            }
            await this.IDBHelper.save('chatData', {
                id: 'panelVisibilityConfig',
                value: value
            });
        } catch (error) {
            console.error('保存面板可见性设置失败:', error);
            WA_JS_Panel.showToast('设置保存失败');
        }
    },

    // 加载面板可见性配置
    loadPanelVisibilityConfig: async function() {
        try {
            if (!this.IDBHelper || !this.IDBHelper.get) {
                console.warn("IDBHelper not available or missing get method for panel visibility config");
                return {
                    mode: 'show',
                    opacity: 0.4
                };
            }
            const config = await this.IDBHelper.get('chatData', 'panelVisibilityConfig');
            return config ? config.value : {
                mode: 'show',
                opacity: 0.4
            };
        } catch (error) {
            console.error("Error loading panel visibility config:", error);
            return {
                mode: 'show',
                opacity: 0.4
            };
        }
    },

    setWppLimitConfig: function(id, value) {
        try {
            if (window.WPP && window.WPP.conn && typeof window.WPP.conn.setLimit === 'function') {
                WPP.conn.setLimit(id, value);
                WA_JS_Panel.showToast('设置已更新');
            } else {
                WA_JS_Panel.showToast('无法应用设置：WPP 连接未初始化');
            }
        } catch (error) {
            console.error('设置限制失败:', error);
            WA_JS_Panel.showToast('设置更新失败');
        }
    },

    toggleUnlimitedPin: function(isChecked) {
        try {
            if (window.WPP && window.WPP.conn && typeof window.WPP.conn.setLimit === 'function') {
                WPP.conn.setLimit('unlimitedPin', isChecked);
                WA_JS_Panel.showToast(`无限置顶已${isChecked ? '开启' : '关闭'}`);
            } else {
                WA_JS_Panel.showToast('无法应用设置：WPP 连接未初始化');
            }
        } catch (error) {
            console.error('设置无限置顶失败:', error);
            WA_JS_Panel.showToast('设置更新失败');
        }
    },

    // 保存在线状态设置
    savePresenceConfig: async function(config) {
        try {
            if (!this.IDBHelper || !this.IDBHelper.save) {
                console.warn("IDBHelper not available or missing save method for presence config");
                return;
            }
            await this.IDBHelper.save('chatData', {
                id: 'presenceConfig',
                value: config
            });
        } catch (error) {
            console.error('保存在线状态设置失败:', error);
            WA_JS_Panel.showToast('设置保存失败');
        }
    },

    // 加载在线状态设置
    loadPresenceConfig: async function() {
        try {
            if (!this.IDBHelper || !this.IDBHelper.get) {
                console.warn("IDBHelper not available or missing get method for presence config");
                return { keepAlive: false, available: undefined };
            }
            const config = await this.IDBHelper.get('chatData', 'presenceConfig');
            // 确保返回的配置包含所有必要的字段，即使config存在也要检查keepAlive字段
            return {
                keepAlive: config?.value?.keepAlive ?? false,
                available: config?.value?.available ?? undefined
            };
        } catch (error) {
            console.error("Error loading presence config:", error);
            return { keepAlive: false, available: undefined };
        }
    },

    addStyles: function() {
        // 检查是否已经添加了样式
        const styleId = 'general-functions-styles';
        if (document.getElementById(styleId)) {
            return; // 样式已经添加，避免重复
        }
        
        // 添加基本样式
        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
            #generalFunctions {
                background-color: var(--wa-panel-background);
                color: var(--wa-panel-text-primary);
                padding: 15px;
                border-radius: 8px;
            }
            
            #generalFunctions h4 {
                color: var(--wa-panel-accent-color);
                margin-bottom: 15px;
            }
            
            #generalFunctions details {
                margin-bottom: 10px;
            }
            
            #generalFunctions summary {
                color: var(--wa-panel-accent-color);
                font-weight: bold;
                cursor: pointer;
            }
            
            #generalFunctions input[type="text"],
            #generalFunctions input[type="password"],
            #generalFunctions input[type="number"] {
                background-color: var(--wa-panel-input-background);
                color: var(--wa-panel-input-text);
                border: 1px solid var(--wa-panel-border-color);
                border-radius: 4px;
                padding: 5px;
                font-size: 14px;
            }
            
            #generalFunctions input[type="checkbox"],
            #generalFunctions input[type="radio"] {
                accent-color: var(--wa-panel-accent-color);
            }
            
            #generalFunctions label {
                color: var(--wa-panel-text-primary);
            }
            
            #generalFunctions button {
                background-color: var(--wa-panel-accent-color);
                color: var(--wa-panel-text-primary);
                border: none;
                border-radius: 4px;
                padding: 8px 12px;
                cursor: pointer;
                transition: background-color 0.3s ease;
            }
            
            #generalFunctions button:hover {
                background-color: var(--wa-panel-button-hover);
            }
            
            /* 在线状态和面板可见设置样式 */
            #generalFunctions .option-box {
                padding: 10px;
                text-align: center;
                border: 2px solid var(--wa-panel-border-color);
                border-radius: 8px;
                background-color: var(--wa-panel-background-deep);
                cursor: pointer;
                transition: all 0.3s ease;
                position: relative;
            }
            
            #generalFunctions .option-box:hover {
                border-color: #25d366;
                background-color: rgba(37, 211, 102, 0.05);
            }
            
            #generalFunctions .option-box.selected {
                border-color: var(--wa-panel-accent-color);
                background-color: var(--wa-panel-accent-background);
            }
            
            #generalFunctions .presence-options,
            #generalFunctions .visibility-options,
            #generalFunctions .theme-options {
                display: flex;
                gap: 10px;
                margin-bottom: 15px;
            }
            
            #generalFunctions .presence-option,
            #generalFunctions .visibility-option,
            #generalFunctions .theme-option {
                flex: 1;
                position: relative;
            }
            
            #generalFunctions span {
                color: var(--wa-panel-text-primary);
            }
        `;
        document.head.appendChild(style);
        
        // 添加深色模式专用样式
        const darkStyle = document.createElement('style');
        darkStyle.id = 'general-functions-dark-style';
        darkStyle.textContent = `
            body[data-panel-theme="dark"] #generalFunctions .option-box {
                background-color: var(--wa-panel-background-deep);
                border-color: var(--wa-panel-border-color);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #generalFunctions input[type="radio"]:checked + .option-box,
            body[data-panel-theme="dark"] #generalFunctions .option-box.selected {
                border-color: var(--wa-panel-accent-color);
                background-color: #233138;
                box-shadow: 0 0 5px rgba(37, 211, 102, 0.3);
            }
            
            body[data-panel-theme="dark"] #generalFunctions #openaiApiKey,
            body[data-panel-theme="dark"] #generalFunctions #raidCount {
                background-color: var(--wa-panel-input-background);
                color: var(--wa-panel-input-text);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #generalFunctions {
                background-color: var(--wa-panel-background);
            }
            
            body[data-panel-theme="dark"] #generalFunctions summary {
                color: var(--wa-panel-accent-color);
            }
            
            /* 增强深色模式下所有文字的可见度 */
            body[data-panel-theme="dark"] #generalFunctions span {
                color: #e9edef !important;
                text-shadow: 0 0 0.5px rgba(0,0,0,0.2);
            }
            
            body[data-panel-theme="dark"] #generalFunctions #raidCountHint {
                color: #aebac1 !important;
            }
            
            body[data-panel-theme="dark"] #generalFunctions .option-box {
                background-color: var(--wa-panel-background-deep);
                border: 2px solid var(--wa-panel-border-color);
            }
            
            /* 增强深色模式下选中状态文字的可见度 */
            body[data-panel-theme="dark"] #generalFunctions input[type="radio"]:checked + .option-box span,
            body[data-panel-theme="dark"] #generalFunctions .option-box.selected span {
                color: #4cffb4 !important;
                font-weight: bold;
                text-shadow: 0 0 1px rgba(0,0,0,0.5);
            }
            
            /* 增强选中状态的视觉反馈 */
            #generalFunctions .option-box.selected,
            #generalFunctions input[type="radio"]:checked + .option-box {
                position: relative;
            }
            
            #generalFunctions .option-box.selected::after,
            #generalFunctions input[type="radio"]:checked + .option-box::after {
                content: "✓";
                position: absolute;
                top: 5px;
                right: 5px;
                color: #36f593;
                font-weight: bold;
                font-size: 12px;
                text-shadow: 0 0 1px rgba(0,0,0,0.7);
            }
            
            /* 亮色模式增强对比 */
            #generalFunctions .option-box.selected,
            #generalFunctions input[type="radio"]:checked + .option-box {
                border-color: #128C7E;
                background-color: #008069;
            }
            
            /* 深色模式选中状态的背景和边框 */
            body[data-panel-theme="dark"] #generalFunctions .option-box.selected,
            body[data-panel-theme="dark"] #generalFunctions input[type="radio"]:checked + .option-box {
                border-color: #36f593;
                background-color: #1a2f3a;
            }
        `;
        document.head.appendChild(darkStyle);
    },

    /**
     * 更新主按钮图标
     */
    updateMainButtonIcon: async function() {
        const mainButton = document.getElementById('wa-js-main-button');
        if (!mainButton) return;

        if (WA_JS_Panel.avatarButtonEnabled) {
            try {
                // 获取头像
                let avatarObj = null;
                let hasAvatar = true;
                try {
                    avatarObj = await WPP.profile.getMyProfilePicture();
                    if (!avatarObj || (!avatarObj.eurl && !avatarObj.previewEurl)) {
                        hasAvatar = false;
                    }
                } catch (e) {
                    hasAvatar = false;
                }

                                // 获取用户信息（无论是否有头像都获取）
                let userName = '';
                let userId = '';
                try {
                    userName = await WPP.profile.getMyProfileName() || '未知用户';
                    // 获取当前用户的完整ID
                    const userWid = WPP.conn.wid || WPP.conn.me || WPP.whatsapp.UserID;
                    userId = userWid ? userWid.toString() : (avatarObj?.id ? avatarObj.id.toString() : '未知ID');
                } catch (e) {
                    userName = '未知用户';
                    userId = '未知ID';
                }

                if (hasAvatar && avatarObj && avatarObj.eurl) {
                    // 使用头像作为按钮图标
                    mainButton.innerHTML = `
                        <img src="${avatarObj.eurl}?t=${Date.now()}" alt="头像" 
                            draggable="false" 
                            style="
                                width: 70px; 
                                height: 70px; 
                                border-radius: 50%; 
                                object-fit: cover; 
                                border: 2px solid #25D366;
                                box-shadow: 0 2px 8px rgba(0,0,0,0.15);
                                pointer-events: none;
                                user-select: none;
                                -webkit-user-drag: none;
                                -khtml-user-drag: none;
                                -moz-user-drag: none;
                                -o-user-drag: none;
                            ">
                    `;
                    
                    // 重新绑定防拖拽事件
                    this.bindAntiDragEvents(mainButton);
                } else {
                    // 没有头像，使用默认图标
                    this.setDefaultMainButtonIcon(mainButton);
                }
                
                // 无论是否有头像，都创建用户信息显示
                await this.createUserInfoDisplay(userName, userId);
            } catch (error) {
                console.error('更新主按钮图标失败:', error);
                // 出错时使用默认图标
                this.setDefaultMainButtonIcon(mainButton);
                this.removeUserInfoDisplay();
            }
        } else {
            // 功能关闭时使用默认图标并隐藏用户信息
            this.setDefaultMainButtonIcon(mainButton);
            this.removeUserInfoDisplay();
        }
    },

    /**
     * 绑定防拖拽事件
     */
    bindAntiDragEvents: function(mainButton) {
        // 移除已有的事件监听器
        mainButton.removeEventListener('dragstart', this.preventDrag);
        mainButton.removeEventListener('selectstart', this.preventSelect);
        
        // 重新绑定事件
        mainButton.addEventListener('dragstart', this.preventDrag);
        mainButton.addEventListener('selectstart', this.preventSelect);
    },

    /**
     * 阻止拖拽事件
     */
    preventDrag: function(e) {
        e.preventDefault();
        return false;
    },

    /**
     * 阻止选择事件
     */
    preventSelect: function(e) {
        e.preventDefault();
        return false;
    },

    /**
     * 创建用户信息显示
     */
    createUserInfoDisplay: async function(userName, userId) {
        // 移除已存在的用户信息
        this.removeUserInfoDisplay();
        
        const mainButton = document.getElementById('wa-js-main-button');
        if (!mainButton) return;
        
        // 直接从DOM获取更准确的用户信息
        const profileNameInput = document.getElementById('profileNameInput');
        const profileIdSpan = document.getElementById('profileId');
        
        const actualUserName = profileNameInput ? profileNameInput.value.trim() : (userName || '未知用户');
        const actualUserId = profileIdSpan ? profileIdSpan.textContent.trim() : (userId || '未知ID');
        
        // 创建用户信息容器
        const userInfoContainer = document.createElement('div');
        userInfoContainer.id = 'wa-user-info-display';
        userInfoContainer.style.cssText = `
            position: fixed;
            pointer-events: none;
            user-select: none;
            z-index: 10003;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            animation: fadeInUserInfo 0.5s ease-out;
        `;
        
        // 用户名显示（在头像左上方）
        const nameDisplay = document.createElement('div');
        nameDisplay.style.cssText = `
            position: absolute;
            right: 20px;
            top: 12px;
            background: linear-gradient(135deg, #25d366 0%, #20b358 50%, #128c7e 100%);
            color: white;
            padding: 6px 12px;
            border-radius: 18px;
            font-size: 12px;
            font-weight: 600;
            white-space: nowrap;
            box-shadow: 0 3px 15px rgba(37, 211, 102, 0.4), inset 0 1px 0 rgba(255, 255, 255, 0.3);
            border: 1px solid rgba(255, 255, 255, 0.3);
            backdrop-filter: blur(10px);
            max-width: 140px;
            overflow: hidden;
            text-overflow: ellipsis;
            transform: translateZ(0);
            transition: all 0.3s ease;
        `;
        nameDisplay.textContent = actualUserName;
        
        // 用户ID显示（在头像左侧）
        const idDisplay = document.createElement('div');
        idDisplay.style.cssText = `
            position: absolute;
            right: 20px;
            top: 40px;
            background: linear-gradient(135deg, rgba(255, 255, 255, 0.98) 0%, rgba(248, 250, 252, 0.95) 100%);
            color: #555;
            padding: 5px 10px;
            border-radius: 12px;
            font-size: 10px;
            font-weight: 500;
            white-space: nowrap;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.8);
            border: 1px solid rgba(37, 211, 102, 0.3);
            max-width: 140px;
            overflow: hidden;
            text-overflow: ellipsis;
            font-family: 'SF Mono', 'Monaco', 'Menlo', 'Courier New', monospace;
            letter-spacing: 0.3px;
            transform: translateZ(0);
            transition: all 0.3s ease;
        `;
        
        // 处理长ID显示
        let displayId = actualUserId;
        if (displayId.length > 20) {
            const parts = displayId.split('@');
            if (parts.length === 2) {
                // 如果是手机号@c.us格式，只显示前面的号码
                displayId = parts[0];
            } else {
                // 其他情况截断
                displayId = displayId.substring(0, 18) + '...';
            }
        }
        idDisplay.textContent = displayId;
        
        // 上方装饰圆点（在用户名旁边）
        const topDecorDot = document.createElement('div');
        topDecorDot.style.cssText = `
            position: absolute;
            right: 10px;
            top: 25px;
            width: 6px;
            height: 6px;
            background: radial-gradient(circle, #25d366 0%, #128c7e 100%);
            border-radius: 50%;
            box-shadow: 0 0 10px rgba(37, 211, 102, 0.6);
            animation: pulse 2s infinite;
        `;
        
        // 下方装饰圆点（在ID旁边）
        const bottomDecorDot = document.createElement('div');
        bottomDecorDot.style.cssText = `
            position: absolute;
            right: 8px;
            top: 56px;
            width: 4px;
            height: 4px;
            background: radial-gradient(circle, #25d366 0%, #128c7e 100%);
            border-radius: 50%;
            box-shadow: 0 0 8px rgba(37, 211, 102, 0.5);
            animation: pulse 2s infinite 1s;
        `;
        
        // 连接装饰线
        const decorLine = document.createElement('div');
        decorLine.style.cssText = `
            position: absolute;
            right: 10px;
            top: 30px;
            width: 2px;
            height: 20px;
            background: linear-gradient(180deg, transparent 0%, #25d366 30%, #25d366 70%, transparent 100%);
            border-radius: 1px;
            opacity: 0.3;
        `;
        
        // 组装所有元素
        userInfoContainer.appendChild(nameDisplay);
        userInfoContainer.appendChild(idDisplay);
        userInfoContainer.appendChild(topDecorDot);
        userInfoContainer.appendChild(bottomDecorDot);
        userInfoContainer.appendChild(decorLine);
        
        // 获取主按钮位置并定位用户信息
        const buttonRect = mainButton.getBoundingClientRect();
        userInfoContainer.style.left = `${buttonRect.left}px`;
        userInfoContainer.style.top = `${buttonRect.top}px`;
        
        document.body.appendChild(userInfoContainer);
        
        // 添加CSS动画
        this.addUserInfoStyles();
        
        console.log('✅ 用户信息显示已创建:', actualUserName, displayId);
    },

    /**
     * 移除用户信息显示
     */
    removeUserInfoDisplay: function() {
        const existingInfo = document.getElementById('wa-user-info-display');
        if (existingInfo) {
            // 添加淡出动画
            existingInfo.style.animation = 'fadeOutUserInfo 0.3s ease-in forwards';
            setTimeout(() => {
                if (existingInfo.parentNode) {
                    existingInfo.parentNode.removeChild(existingInfo);
                }
            }, 300);
        }
    },

    /**
     * 添加用户信息显示的样式和动画
     */
    addUserInfoStyles: function() {
        const styleId = 'wa-user-info-styles';
        if (document.getElementById(styleId)) return;
        
        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
            @keyframes fadeInUserInfo {
                0% {
                    opacity: 0;
                    transform: translate(-50%, -50%) scale(0.8);
                }
                100% {
                    opacity: 1;
                    transform: translate(-50%, -50%) scale(1);
                }
            }
            
            @keyframes fadeOutUserInfo {
                0% {
                    opacity: 1;
                    transform: translate(-50%, -50%) scale(1);
                }
                100% {
                    opacity: 0;
                    transform: translate(-50%, -50%) scale(0.8);
                }
            }
            
            @keyframes pulse {
                0%, 100% {
                    opacity: 0.6;
                    transform: translateY(-50%) scale(1);
                }
                50% {
                    opacity: 1;
                    transform: translateY(-50%) scale(1.2);
                }
            }
            
            /* 深色模式下的样式优化 */
            body[data-panel-theme="dark"] #wa-user-info-display div:nth-child(2) {
                background: rgba(40, 44, 52, 0.95) !important;
                color: #e9edef !important;
                border-color: rgba(37, 211, 102, 0.5) !important;
            }
        `;
        document.head.appendChild(style);
    },

    /**
     * 更新用户信息位置（在拖拽时调用）
     */
    updateUserInfoPosition: function() {
        const userInfo = document.getElementById('wa-user-info-display');
        const mainButton = document.getElementById('wa-js-main-button');
        
        if (userInfo && mainButton) {
            const buttonRect = mainButton.getBoundingClientRect();
            userInfo.style.left = `${buttonRect.left}px`;
            userInfo.style.top = `${buttonRect.top}px`;
        }
    },

    /**
     * 初始化用户信息位置监听器
     */
    initUserInfoPositionListeners: function() {
        // 监听窗口大小变化
        window.addEventListener('resize', () => {
            this.updateUserInfoPosition();
        });

        // 监听页面滚动
        window.addEventListener('scroll', () => {
            this.updateUserInfoPosition();
        });

        // 监听页面可见性变化，当切换标签页回来时更新位置
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden) {
                setTimeout(() => {
                    this.updateUserInfoPosition();
                }, 100);
            }
        });
    },

    /**
     * 设置默认主按钮图标
     */
    setDefaultMainButtonIcon: function(mainButton) {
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
        
        // 为默认图标也绑定防拖拽事件
        this.bindAntiDragEvents(mainButton);
    },

    /**
     * 加载并渲染个人资料信息
     */
    loadProfileData: async function() {
        try {
            // 获取昵称
            const name = await WPP.profile.getMyProfileName();
            // 获取头像
            let avatarObj = null;
            let hasAvatar = true;
            try {
                avatarObj = await WPP.profile.getMyProfilePicture();
                if (!avatarObj || (!avatarObj.eurl && !avatarObj.previewEurl)) {
                    hasAvatar = false;
                }
            } catch (e) {
                avatarObj = null;
                hasAvatar = false;
            }
            // 获取状态
            let status = '';
            try {
                status = await WPP.profile.getMyStatus();
            } catch (e) {
                status = '';
            }
            // 是否企业号
            let isBusiness = false;
            try {
                isBusiness = await WPP.profile.isBusiness();
            } catch (e) {
                isBusiness = false;
            }
            // 渲染到面板
            const avatarEl = document.getElementById('profileAvatar');
            const avatarBox = document.getElementById('profileAvatarBox');
            let noAvatarDiv = document.getElementById('noAvatarDiv');
            if (!noAvatarDiv && avatarBox) {
                noAvatarDiv = document.createElement('div');
                noAvatarDiv.id = 'noAvatarDiv';
                noAvatarDiv.style.cssText = `
                    width: 64px; height: 64px; border-radius: 50%; 
                    background: linear-gradient(135deg, #e0e0e0 0%, #bdbdbd 100%);
                    display: flex; align-items: center; justify-content: center;
                    color: #888; font-size: 15px; font-weight: bold; position: absolute; left: 0; top: 0; z-index: 1;
                `;
                noAvatarDiv.innerText = '无头像';
                avatarBox.appendChild(noAvatarDiv);
            }
            if (hasAvatar && avatarObj && avatarObj.eurl) {
                // 加时间戳强制刷新缓存
                avatarEl.src = avatarObj.eurl + '?t=' + Date.now();
                avatarEl.style.display = 'block';
                if (noAvatarDiv) noAvatarDiv.style.display = 'none';
            } else {
                // 彻底移除src，防止img残留
                avatarEl.removeAttribute('src');
                avatarEl.style.display = 'none';
                if (noAvatarDiv) noAvatarDiv.style.display = 'flex';
            }
            const nameInput = document.getElementById('profileNameInput');
            if (nameInput) nameInput.value = name || '';
            const statusInput = document.getElementById('profileStatusInput');
            if (statusInput) statusInput.value = status || '';
            const businessTag = document.getElementById('profileBusinessTag');
            if (businessTag) businessTag.style.display = isBusiness ? 'inline-block' : 'none';
            const profileIdSpan = document.getElementById('profileId');
            if (profileIdSpan) profileIdSpan.textContent = avatarObj && avatarObj.id ? avatarObj.id : '';

            // 商业信息区显示/隐藏和事件绑定
            const businessSection = document.getElementById('businessProfileSection');
            if (businessSection) {
                if (isBusiness) {
                    businessSection.style.display = 'block';
                    await GeneralFunctions.loadBusinessProfileData();
                    GeneralFunctions.bindBusinessProfileEvents();
                } else {
                    businessSection.style.display = 'none';
                }
            }

            // 更新主按钮图标
            await this.updateMainButtonIcon();
        } catch (err) {
            console.error('加载个人资料失败:', err);
        }
    },

    /**
     * 绑定个人资料相关事件
     */
    bindProfileEvents: function() {
        // 头像上传
        const avatarUploadBtn = document.getElementById('profileAvatarUploadBtn');
        const avatarInput = document.getElementById('profileAvatarInput');
        if (avatarUploadBtn && avatarInput) {
            avatarUploadBtn.onclick = () => avatarInput.click();
            avatarInput.onchange = async (e) => {
                const file = e.target.files[0];
                if (!file) return;
                // 弹出裁剪弹窗
                this.showAvatarCropper(file, async (base64) => {
                    try {
                        const res = await WPP.profile.setMyProfilePicture(base64);
                        if (res && res.status === 200) {
                            WA_JS_Panel.showToast('头像已更新');
                            // 强制刷新头像和主按钮图标
                            setTimeout(async () => {
                                await this.loadProfileData();
                                await this.updateMainButtonIcon();
                            }, 2000);
                        } else {
                            WA_JS_Panel.showToast('头像更新失败');
                        }
                    } catch (err) {
                        WA_JS_Panel.showToast('头像上传失败');
                    }
                });
            };
        }
        // 头像移除
        const avatarRemoveBtn = document.getElementById('profileAvatarRemoveBtn');
        if (avatarRemoveBtn) {
            avatarRemoveBtn.onclick = async () => {
                try {
                    await WPP.profile.removeMyProfilePicture();
                    WA_JS_Panel.showToast('头像已移除');
                    // 立即本地切换UI为无头像
                    const avatarEl = document.getElementById('profileAvatar');
                    const noAvatarDiv = document.getElementById('noAvatarDiv');
                    if (avatarEl) avatarEl.style.display = 'none';
                    if (noAvatarDiv) noAvatarDiv.style.display = 'flex';
                    // 立即更新主按钮图标为默认图标
                    await this.updateMainButtonIcon();
                    // 2秒后再刷新数据
                    setTimeout(async () => {
                        await this.loadProfileData();
                        await this.updateMainButtonIcon();
                    }, 4000);
                } catch (err) {
                    WA_JS_Panel.showToast('头像移除失败');
                }
            };
        }
        // 昵称保存
        const nameSaveBtn = document.getElementById('profileNameSaveBtn');
        const nameInput = document.getElementById('profileNameInput');
        if (nameSaveBtn && nameInput) {
            nameSaveBtn.onclick = async () => {
                const newName = nameInput.value.trim();
                if (!newName) return WA_JS_Panel.showToast('昵称不能为空');
                try {
                    await WPP.profile.setMyProfileName(newName);
                    WA_JS_Panel.showToast('昵称已更新');
                    this.loadProfileData();
                } catch (err) {
                    WA_JS_Panel.showToast('昵称更新失败');
                }
            };
        }
        // 状态保存
        const statusSaveBtn = document.getElementById('profileStatusSaveBtn');
        const statusInput = document.getElementById('profileStatusInput');
        if (statusSaveBtn && statusInput) {
            statusSaveBtn.onclick = async () => {
                const newStatus = statusInput.value.trim();
                try {
                    await WPP.profile.setMyStatus(newStatus);
                    WA_JS_Panel.showToast('状态已更新');
                    this.loadProfileData();
                } catch (err) {
                    WA_JS_Panel.showToast('状态更新失败');
                }
            };
        }
    },

    /**
     * 处理图片文件转base64
     */
    handleProfileImageUpload: function(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = function(e) {
                resolve(e.target.result);
            };
            reader.onerror = function() {
                reject('图片读取失败');
            };
            reader.readAsDataURL(file);
        });
    },

    /**
     * 头像裁剪弹窗
     * file: File对象
     * onConfirm: function(base64) 回调
     */
    showAvatarCropper: function(file, onConfirm) {
        // 创建弹窗遮罩
        let mask = document.createElement('div');
        mask.id = 'wa-avatar-crop-mask';
        mask.style.cssText = `position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:9999;background:rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;`;
        // 弹窗主体
        let box = document.createElement('div');
        box.id = 'wa-avatar-crop-box';
        box.style.cssText = `background:var(--wa-panel-background,#fff);padding:24px 20px 16px 20px;border-radius:12px;box-shadow:0 4px 32px rgba(0,0,0,0.18);display:flex;flex-direction:column;align-items:center;min-width:320px;`;
        // 标题
        let title = document.createElement('div');
        title.innerText = '调整头像';
        title.style.cssText = 'font-size:18px;font-weight:bold;margin-bottom:12px;color:var(--wa-panel-accent-color,#128C7E);';
        // 画布
        let canvas = document.createElement('canvas');
        canvas.width = 256;
        canvas.height = 256;
        canvas.style.cssText = 'border-radius:50%;background:#eee;box-shadow:0 2px 8px rgba(0,0,0,0.08);margin-bottom:12px;';
        // 预览图片
        let img = document.createElement('img');
        img.style.display = 'none';
        // 滑块
        let range = document.createElement('input');
        range.type = 'range';
        range.min = 100;
        range.max = 400;
        range.value = 256;
        range.style.cssText = 'width:220px;margin:8px 0;';
        // 按钮区
        let btns = document.createElement('div');
        btns.style.cssText = 'display:flex;gap:16px;margin-top:8px;';
        let okBtn = document.createElement('button');
        okBtn.innerText = '确定';
        okBtn.style.cssText = 'background:#25d366;color:#fff;padding:6px 18px;border:none;border-radius:4px;font-size:15px;cursor:pointer;';
        let cancelBtn = document.createElement('button');
        cancelBtn.innerText = '取消';
        cancelBtn.style.cssText = 'background:#f44336;color:#fff;padding:6px 18px;border:none;border-radius:4px;font-size:15px;cursor:pointer;';
        btns.appendChild(okBtn);
        btns.appendChild(cancelBtn);
        // 组装
        box.appendChild(title);
        box.appendChild(canvas);
        box.appendChild(range);
        box.appendChild(btns);
        mask.appendChild(box);
        document.body.appendChild(mask);
        // 读取图片
        let ctx = canvas.getContext('2d');
        let imgObj = new window.Image();
        let scale = 1, offsetX = 0, offsetY = 0, dragging = false, startX = 0, startY = 0;
        imgObj.onload = function() {
            scale = Math.max(canvas.width / imgObj.width, canvas.height / imgObj.height);
            offsetX = (canvas.width - imgObj.width * scale) / 2;
            offsetY = (canvas.height - imgObj.height * scale) / 2;
            draw();
        };
        imgObj.src = URL.createObjectURL(file);
        // 拖拽移动
        canvas.onmousedown = function(e) {
            dragging = true;
            startX = e.offsetX - offsetX;
            startY = e.offsetY - offsetY;
        };
        canvas.onmouseup = function() { dragging = false; };
        canvas.onmouseleave = function() { dragging = false; };
        canvas.onmousemove = function(e) {
            if (dragging) {
                offsetX = e.offsetX - startX;
                offsetY = e.offsetY - startY;
                draw();
            }
        };
        // 缩放
        range.oninput = function() {
            let val = parseInt(range.value);
            scale = val / Math.max(imgObj.width, imgObj.height);
            draw();
        };
        // 绘制
        function draw() {
            ctx.clearRect(0,0,canvas.width,canvas.height);
            ctx.save();
            ctx.beginPath();
            ctx.arc(128,128,128,0,2*Math.PI);
            ctx.closePath();
            ctx.clip();
            ctx.drawImage(imgObj, offsetX, offsetY, imgObj.width*scale, imgObj.height*scale);
            ctx.restore();
        }
        // 确定
        okBtn.onclick = function() {
            let data = canvas.toDataURL('image/jpeg',0.92);
            document.body.removeChild(mask);
            onConfirm(data);
        };
        // 取消
        cancelBtn.onclick = function() {
            document.body.removeChild(mask);
        };
    },

    /**
     * 加载并渲染商业信息
     */
    loadBusinessProfileData: async function() {
        try {
            if (!window.WPP || !WPP.profile.getBusinessProfile) return;
            const data = await WPP.profile.getBusinessProfile();
            // 显示分组
            const section = document.getElementById('businessProfileSection');
            if (section) section.style.display = 'block';
            // 渲染各字段
            document.getElementById('bizDesc').textContent = data.description || '';
            document.getElementById('bizCategory').textContent = data.categories && data.categories.localized_display_name ? data.categories.localized_display_name : '';
            document.getElementById('bizAddress').textContent = data.address || '';
            document.getElementById('bizEmail').textContent = data.email || '';
            document.getElementById('bizWebsite').textContent = (data.website && data.website.length) ? data.website.join(', ') : '';
            // 营业时间格式化
            let hours = '';
            if (data.businessHours) {
                const mode = Object.values(data.businessHours)[0]?.mode;
                if (mode === 'open_24h') hours = '24小时营业';
                else if (mode === 'appointment_only') hours = '仅预约';
                else hours = '指定时段';
            }
            document.getElementById('bizHours').textContent = hours;
        } catch (err) {
            // 隐藏分组
            const section = document.getElementById('businessProfileSection');
            if (section) section.style.display = 'none';
        }
    },

    /**
     * 绑定商业信息编辑事件
     */
    bindBusinessProfileEvents: function() {
        // 通用弹窗
        function showInputDialog(title, value, onSave, multiline = false, placeholder = '') {
            let mask = document.createElement('div');
            mask.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:9999;background:rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;';
            let box = document.createElement('div');
            box.style.cssText = 'background:var(--wa-panel-background,#fff);padding:24px 20px 16px 20px;border-radius:12px;box-shadow:0 4px 32px rgba(0,0,0,0.18);display:flex;flex-direction:column;align-items:center;min-width:320px;';
            let titleDiv = document.createElement('div');
            titleDiv.innerText = title;
            titleDiv.style.cssText = 'font-size:17px;font-weight:bold;margin-bottom:12px;color:var(--wa-panel-accent-color,#128C7E);';
            let input = multiline ? document.createElement('textarea') : document.createElement('input');
            input.value = value || '';
            input.placeholder = placeholder;
            input.style.cssText = 'width:240px;padding:8px 6px;font-size:15px;border-radius:4px;border:1px solid #ddd;margin-bottom:14px;';
            let btns = document.createElement('div');
            btns.style.cssText = 'display:flex;gap:16px;';
            let okBtn = document.createElement('button');
            okBtn.innerText = '保存';
            okBtn.style.cssText = 'background:#25d366;color:#fff;padding:6px 18px;border:none;border-radius:4px;font-size:15px;cursor:pointer;';
            let cancelBtn = document.createElement('button');
            cancelBtn.innerText = '取消';
            cancelBtn.style.cssText = 'background:#f44336;color:#fff;padding:6px 18px;border:none;border-radius:4px;font-size:15px;cursor:pointer;';
            btns.appendChild(okBtn);
            btns.appendChild(cancelBtn);
            box.appendChild(titleDiv);
            box.appendChild(input);
            box.appendChild(btns);
            mask.appendChild(box);
            document.body.appendChild(mask);
            okBtn.onclick = () => { onSave(input.value); document.body.removeChild(mask); };
            cancelBtn.onclick = () => document.body.removeChild(mask);
        }
        // 企业描述
        document.getElementById('editBizDescBtn').onclick = () => {
            const val = document.getElementById('bizDesc').textContent;
            showInputDialog('编辑企业描述', val, async (v) => {
                await WPP.profile.editBusinessProfile({ description: v });
                WA_JS_Panel.showToast('企业描述已更新');
                await GeneralFunctions.loadBusinessProfileData();
            }, true, '请输入企业描述');
        };
        // 行业分类
        document.getElementById('editBizCategoryBtn').onclick = () => {
            const val = document.getElementById('bizCategory').textContent;
            showInputDialog('编辑行业分类', val, async (v) => {
                await WPP.profile.editBusinessProfile({ categories: { localized_display_name: v } });
                WA_JS_Panel.showToast('行业分类已更新');
                await GeneralFunctions.loadBusinessProfileData();
            }, false, '请输入行业分类');
        };
        // 地址
        document.getElementById('editBizAddressBtn').onclick = () => {
            const val = document.getElementById('bizAddress').textContent;
            showInputDialog('编辑地址', val, async (v) => {
                await WPP.profile.editBusinessProfile({ address: v });
                WA_JS_Panel.showToast('地址已更新');
                await GeneralFunctions.loadBusinessProfileData();
            }, false, '请输入地址');
        };
        // 邮箱
        document.getElementById('editBizEmailBtn').onclick = () => {
            const val = document.getElementById('bizEmail').textContent;
            showInputDialog('编辑邮箱', val, async (v) => {
                await WPP.profile.editBusinessProfile({ email: v });
                WA_JS_Panel.showToast('邮箱已更新');
                await GeneralFunctions.loadBusinessProfileData();
            }, false, '请输入邮箱');
        };
        // 网站
        document.getElementById('editBizWebsiteBtn').onclick = () => {
            const val = document.getElementById('bizWebsite').textContent;
            showInputDialog('编辑网站（多个用英文逗号分隔，最多2个）', val, async (v) => {
                let arr = v.split(',').map(s => s.trim()).filter(Boolean).slice(0,2);
                await WPP.profile.editBusinessProfile({ website: arr });
                WA_JS_Panel.showToast('网站已更新');
                await GeneralFunctions.loadBusinessProfileData();
            }, false, '请输入网站');
        };
        // 营业时间
        document.getElementById('editBizHoursBtn').onclick = () => {
            // 简化：仅支持三种模式选择
            let mask = document.createElement('div');
            mask.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:9999;background:rgba(0,0,0,0.45);display:flex;align-items:center;justify-content:center;';
            let box = document.createElement('div');
            box.style.cssText = 'background:var(--wa-panel-background,#fff);padding:24px 20px 16px 20px;border-radius:12px;box-shadow:0 4px 32px rgba(0,0,0,0.18);display:flex;flex-direction:column;align-items:center;min-width:320px;';
            let titleDiv = document.createElement('div');
            titleDiv.innerText = '编辑营业时间';
            titleDiv.style.cssText = 'font-size:17px;font-weight:bold;margin-bottom:12px;color:var(--wa-panel-accent-color,#128C7E);';
            let select = document.createElement('select');
            select.style.cssText = 'width:220px;padding:8px 6px;font-size:15px;border-radius:4px;border:1px solid #ddd;margin-bottom:14px;';
            select.innerHTML = '<option value="open_24h">24小时营业</option><option value="appointment_only">仅预约</option><option value="specific_hours">指定时段(默认9:00-18:00)</option>';
            let btns = document.createElement('div');
            btns.style.cssText = 'display:flex;gap:16px;';
            let okBtn = document.createElement('button');
            okBtn.innerText = '保存';
            okBtn.style.cssText = 'background:#25d366;color:#fff;padding:6px 18px;border:none;border-radius:4px;font-size:15px;cursor:pointer;';
            let cancelBtn = document.createElement('button');
            cancelBtn.innerText = '取消';
            cancelBtn.style.cssText = 'background:#f44336;color:#fff;padding:6px 18px;border:none;border-radius:4px;font-size:15px;cursor:pointer;';
            btns.appendChild(okBtn);
            btns.appendChild(cancelBtn);
            box.appendChild(titleDiv);
            box.appendChild(select);
            box.appendChild(btns);
            mask.appendChild(box);
            document.body.appendChild(mask);
            okBtn.onclick = async () => {
                let mode = select.value;
                let hours = {};
                ["mon","tue","wed","thu","fri","sat","sun"].forEach(day => {
                    if (mode === 'open_24h') hours[day] = { mode: 'open_24h' };
                    else if (mode === 'appointment_only') hours[day] = { mode: 'appointment_only' };
                    else hours[day] = { mode: 'specific_hours', hours: [[540,1080]] }; // 9:00-18:00
                });
                await WPP.profile.editBusinessProfile({ businessHours: hours });
                WA_JS_Panel.showToast('营业时间已更新');
                await GeneralFunctions.loadBusinessProfileData();
                document.body.removeChild(mask);
            };
            cancelBtn.onclick = () => document.body.removeChild(mask);
        };
    },

    /**
     * 导出聊天内容为HTML或PDF，支持全类型，无法下载的媒体跳过并提示
     * 优化版本：支持虚拟滚动和分页加载，减少大文件时的DOM占用
     */
    exportChatContent: async function(chatId, type, statusDiv, params = {}) {
        // 工具函数：安全提取用户短ID
        function getUserShort(jid) {
            if (typeof jid === 'string') {
                return jid.split('@')[0];
            }
            return '';
        }
        // 工具函数：HTML转义
        function escapeHtml(str) {
            if (!str) return '';
            return str.replace(/[&<>'"]/g, function (c) {
                return ({
                    '&': '&amp;',
                    '<': '&lt;',
                    '>': '&gt;',
                    "'": '&#39;',
                    '"': '&quot;'
                })[c];
            });
        }
        // 联系人信息缓存
        const contactCache = new Map();
        
        // 获取显示名（昵称+号码）- 同步版本，用于向后兼容
        function getDisplayName(msg, fallbackJid) {
            const jid = fallbackJid || msg.author || msg.from || '';
            const name = msg.contactName || msg.pushName || msg.name || '';
            if (name && jid) return `${escapeHtml(name)}（${jid}）`;
            if (jid) return jid;
            return '匿名用户'; // 确保始终返回非空字符串
        }
        
        // 异步获取更准确的显示名
        async function getDisplayNameAsync(msg, fallbackJid) {
            const jid = fallbackJid || msg.author || msg.from || '';
            if (!jid) return '匿名用户';
            
            // 规范化 JID
            const normalizedJid = typeof jid === 'string' ? jid : (jid._serialized || jid.toString());
            
            // 检查缓存
            if (contactCache.has(normalizedJid)) {
                const contact = contactCache.get(normalizedJid);
                if (contact && contact.pushname) {
                    return `${escapeHtml(contact.pushname)}（${normalizedJid}）`;
                }
                return normalizedJid;
            }
            
            try {
                // 使用 WPP.contact.get 获取准确的联系人信息
                const contact = await WPP.contact.get(normalizedJid);
                if (contact) {
                    contactCache.set(normalizedJid, contact);
                    if (contact.pushname) {
                        return `${escapeHtml(contact.pushname)}（${normalizedJid}）`;
                    }
                }
            } catch (error) {
                console.warn(`无法获取联系人信息 ${normalizedJid}:`, error);
                // 将空值缓存以避免重复失败的请求
                contactCache.set(normalizedJid, null);
            }
            
            // 回退到消息中的名字信息
            const name = msg.contactName || msg.pushName || msg.name || '';
            if (name) return `${escapeHtml(name)}（${normalizedJid}）`;
            return normalizedJid;
        }
        
        // 使用缓存的显示名（同步版本，用于已预加载的场景）
        function getDisplayNameFromCache(msg, fallbackJid) {
            const jid = fallbackJid || msg.author || msg.from || '';
            if (!jid) return '匿名用户';
            
            // 规范化 JID
            const normalizedJid = typeof jid === 'string' ? jid : (jid._serialized || jid.toString());
            
            // 优先使用预加载的联系人信息
            const contact = contactCache.get(normalizedJid);
            if (contact && contact.pushname) {
                return `${escapeHtml(contact.pushname)}（${normalizedJid}）`;
            }
            
            // 回退到消息中的名字信息
            const name = msg.contactName || msg.pushName || msg.name || '';
            if (name) return `${escapeHtml(name)}（${normalizedJid}）`;
            return normalizedJid;
        }
        
        // 新增：头像缓存和获取系统
        // 头像缓存：新增相同 JID 的 DOM 片段缓存，重复直接复用 HTML，避免重复字符串拼接
        const avatarCache = new Map();
        const avatarHtmlCache = new Map();
        const failedAvatars = new Set(); // 记录获取失败的头像，避免重复尝试
        
        async function getAvatarUrl(jid) {
            if (!jid) return null;
            
            // 规范化 JID
            const normalizedJid = typeof jid === 'string' ? jid : (jid._serialized || jid.toString());
            
            // 检查缓存
            if (avatarCache.has(normalizedJid)) {
                return avatarCache.get(normalizedJid);
            }
            
            // 检查是否已知获取失败
            if (failedAvatars.has(normalizedJid)) {
                return null;
            }
            
            try {
                // 使用正确的API方法获取头像URL
                const avatarUrl = await WPP.contact.getProfilePictureUrl(normalizedJid);
                if (avatarUrl && typeof avatarUrl === 'string') {
                    avatarCache.set(normalizedJid, avatarUrl);
                    return avatarUrl;
                }
            } catch (error) {
                console.warn(`无法获取头像 ${normalizedJid}:`, error);
                if (error.message && error.message.includes('not a function')) {
                    console.error('WPP.contact.getProfilePictureUrl 方法不可用，请检查 WA-JS 版本');
                }
            }
            
            // 记录获取失败
            failedAvatars.add(normalizedJid);
            avatarCache.set(normalizedJid, null);
            return null;
        }
        // 简易 Markdown-lite 转换 (*bold* _italic_ ~del~ `code` > quote)
        function formatText(raw) {
            if (!raw) return '';
            // 先做 HTML 转义
            let txt = escapeHtml(raw);
            // 行级 blockquote 处理
            txt = txt.split(/\n/).map(line => {
                if (line.startsWith('&gt; ')) {
                    return `<blockquote>${line.slice(6)}</blockquote>`;
                }
                return line;
            }).join('\n');
            // inline 格式
            const rules = [
                { re: /\*([^*]+)\*/g, rep: '<strong>$1</strong>' },
                { re: /_([^_]+)_/g, rep: '<em>$1</em>' },
                { re: /~([^~]+)~/g, rep: '<del>$1</del>' },
                { re: /`([^`]+)`/g, rep: '<code>$1</code>' }
            ];
            rules.forEach(r => { txt = txt.replace(r.re, r.rep); });
            return txt.replace(/\n/g, '<br/>');
        }
        function sanitizeQuote(s){
            const pairs=['*','_','~','`'];
            pairs.forEach(ch=>{
                let count=(s.match(new RegExp(`\\${ch}`,'g'))||[]).length;
                while(count%2!==0){
                    // 移除最后一个不成对的符号，而不是截断整段文本
                    const idx=s.lastIndexOf(ch);
                    if(idx>-1){
                        s = s.slice(0, idx) + s.slice(idx+1);
                    }
                    // 重新计算，防止仍有奇数个符号
                    count=(s.match(new RegExp(`\\${ch}`,'g'))||[]).length;
                }
            });
            return s;
        }
        // 生成安全锚点 ID，用于引用跳转
        function anchorId(key){
            if(!key) return '';
            return 'm_'+String(key).replace(/[^A-Za-z0-9_-]/g,'');
        }
        if (!window.WPP || !WPP.chat || !WPP.chat.getMessages) {
            statusDiv.textContent = 'WPP API 不可用';
            return;
        }
        let messages = [];
        try {
            messages = await WPP.chat.getMessages(chatId, params);
        } catch (e) {
            statusDiv.textContent = '获取消息失败：' + (e.message || e);
            return;
        }
        if (!messages.length) {
            statusDiv.textContent = '没有获取到任何消息';
            return;
        }
        
        // 收集所有需要预加载的用户ID
        const uniqueJids = new Set();
        messages.forEach(msg => {
            const jid = msg.author || msg.sender || msg.from || '';
            if (jid && !msg.fromMe) { // 排除自己发送的消息
                uniqueJids.add(typeof jid === 'string' ? jid : (jid._serialized || jid.toString()));
            }
            
            // 同时预加载引用消息发送者的信息
            if (msg.quotedParticipant) {
                uniqueJids.add(msg.quotedParticipant);
            }
        });
        
        const userCount = uniqueJids.size;
        if (userCount === 0) {
            console.log('无需预加载用户信息');
        } else {
            statusDiv.textContent = `正在同时获取 ${userCount} 个用户的头像和联系人信息...`;
            console.log(`开始同时获取 ${userCount} 个用户的信息...`);
        }
        
        // 如果有用户需要获取信息，则同时获取头像和联系人信息
        if (userCount > 0) {
            const REQUEST_TIMEOUT = 1500; // 单个请求超时1.5秒，加速失败快返
            const jidArray = Array.from(uniqueJids);
            
            // 同时获取头像和联系人信息的函数
            const getUserInfo = async (jid) => {
                const promises = [];
                
                // 头像获取 Promise
                const avatarPromise = Promise.race([
                    getAvatarUrl(jid),
                    new Promise((_, reject) => 
                        setTimeout(() => reject(new Error('头像获取超时')), REQUEST_TIMEOUT)
                    )
                ]).catch(error => {
                    console.warn(`头像获取失败 ${jid}:`, error.message);
                    return null;
                });
                
                // 联系人信息获取 Promise
                const contactPromise = Promise.race([
                    WPP.contact.get(jid),
                    new Promise((_, reject) => 
                        setTimeout(() => reject(new Error('联系人信息获取超时')), REQUEST_TIMEOUT)
                    )
                ]).then(contact => {
                    if (contact) {
                        contactCache.set(jid, contact);
                    }
                    return contact;
                }).catch(error => {
                    console.warn(`联系人信息获取失败 ${jid}:`, error.message);
                    contactCache.set(jid, null);
                    return null;
                });
                
                // 同时执行两个请求
                return Promise.allSettled([avatarPromise, contactPromise]);
            };
            
            try {
                console.log(`开始同时获取 ${jidArray.length} 个用户的头像和联系人信息...`);
                
                // 完全并发，同时发起所有请求
                const startTime = Date.now();
                const allPromises = jidArray.map((jid, index) => {
                    return getUserInfo(jid).then(results => {
                        // 更新进度（每完成10个或最后一个时更新）
                        const completed = index + 1;
                        if (completed % 10 === 0 || completed === jidArray.length) {
                            statusDiv.textContent = `获取用户信息中... (${completed}/${jidArray.length})`;
                        }
                        return results;
                    });
                });
                
                await Promise.allSettled(allPromises);
                
                const endTime = Date.now();
                const duration = ((endTime - startTime) / 1000).toFixed(2);
                
                console.log(`✅ 用户信息获取完成，用时: ${duration}秒`);
                console.log(`✅ 头像加载: ${avatarCache.size - failedAvatars.size}成功, ${failedAvatars.size}失败`);
                console.log(`✅ 联系人信息: ${contactCache.size}个`);
                
            } catch (error) {
                console.warn('用户信息获取出错:', error);
            }
        }

        // 新增：构建消息索引 Map，便于后续解析引用消息
        const msgIndexMap = new Map();
        messages.forEach(m => {
            if (m && m.id) {
                const key = typeof m.id === 'string' ? m.id : (m.id._serialized || '');
                if (key) msgIndexMap.set(key, m);
            }
        });
        // --- 并发下载与超时设置 ---
        const MAX_CONCURRENCY = 128; // 同时下载媒体的最大并发数（提高并发）
        const DOWNLOAD_TIMEOUT = 350; // 单次下载超时（毫秒，快速失败）

        // 简易并发池（批量），以批大小切片，减少长链 promise 带来的调度开销
        async function asyncPool(limit, array, iteratorFn) {
            const ret = new Array(array.length);
            let index = 0;
            while (index < array.length) {
                const slice = array.slice(index, index + limit);
                await Promise.all(slice.map((item, i) => iteratorFn(item, index + i).then(res => { ret[index + i] = res; })));
                index += limit;
            }
            return ret;
        }

        // wa-decrypt核心JS片段（仅图片解密，简化版）
        const waDecryptScript = [
          '<script>',
          'async function decryptImage(btn, encUrl, mediaKey, mimetype) {',
          '    btn.disabled = true;',
          '    btn.innerText = "解密中...";',
          '    try {',
          '        const resp = await fetch(encUrl);',
          '        const encBuffer = await resp.arrayBuffer();',
          '        function base64ToArrayBuffer(base64) {',
          '            const binary = atob(base64);',
          '            const len = binary.length;',
          '            const bytes = new Uint8Array(len);',
          '            for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);',
          '            return bytes.buffer;',
          '        }',
          '        async function deriveKeys(mediaKey, mediaType) {',
          '            const HKDFInfoKeys = {',
          '                image: "WhatsApp Image Keys",',
          '                video: "WhatsApp Video Keys",',
          '                audio: "WhatsApp Audio Keys",',
          '                document: "WhatsApp Document Keys"',
          '            };',
          '            const info = HKDFInfoKeys[mediaType] || HKDFInfoKeys["image"];',
          '            const key = await window.crypto.subtle.importKey("raw", base64ToArrayBuffer(mediaKey), "HKDF", false, ["deriveBits"]);',
          '            const salt = new Uint8Array(32);',
          '            const derived = await window.crypto.subtle.deriveBits({',
          '                name: "HKDF",',
          '                hash: "SHA-256",',
          '                salt: salt,',
          '                info: new TextEncoder().encode(info)',
          '            }, key, 512);',
          '            return new Uint8Array(derived);',
          '        }',
          '        async function decrypt(encBuffer, mediaKey, mimetype) {',
          '            const mediaType = mimetype.startsWith("video") ? "video" : "image";',
          '            const keys = await deriveKeys(mediaKey, mediaType);',
          '            const iv = keys.slice(0, 16);',
          '            const cipherKey = keys.slice(16, 48);',
          '            const data = new Uint8Array(encBuffer).slice(0, -10);',
          '            const alg = { name: "AES-CBC", iv: iv };',
          '            const cryptoKey = await window.crypto.subtle.importKey("raw", cipherKey, alg, false, ["decrypt"]);',
          '            const decrypted = await window.crypto.subtle.decrypt(alg, cryptoKey, data);',
          '            return new Uint8Array(decrypted);',
          '        }',
          '        const raw = await decrypt(encBuffer, mediaKey, mimetype);',
          '        function arrayBufferToBase64(buffer) {',
          '            let binary = "";',
          '            const bytes = new Uint8Array(buffer);',
          '            for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);',
          '            return btoa(binary);',
          '        }',
          '        const base64 = arrayBufferToBase64(raw);',
          '        const img = btn.nextElementSibling;',
          '        img.src = `data:${mimetype};base64,${base64}`;',
          '        img.style.display = "block";',
          '        btn.style.display = "none";',
          '    } catch (e) {',
          '        btn.innerText = "解密失败";',
          '    }',
          '}',
          '// 将 base64 GIF 视频转为 blob URL 并注入到 <video>',
          'function base64ToBlob(base64, mime) {',
          '  const binary = atob(base64);',
          '  const len = binary.length;',
          '  const bytes = new Uint8Array(len);',
          '  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);',
          '  return new Blob([bytes], { type: mime });',
          '}',
          'window.addEventListener("DOMContentLoaded", () => {',
          '  document.querySelectorAll("video[data-gif-base64]").forEach(v => {',
          '    const b64 = v.getAttribute("data-gif-base64");',
          '    if (b64 && b64.length > 100) {',
          '      const blob = base64ToBlob(b64, "video/mp4");',
          '      v.src = URL.createObjectURL(blob);',
          '    }',
          '  });',
          '});',
          '</script>'
        ].join('\n');

        // Image preview (double-click to zoom) script
        const imagePreviewScript = `\n<script>\n(function(){\n  function initPreview(){\n    if(document.getElementById('imgPreviewOverlay')) return;\n    const overlay=document.createElement('div');\n    overlay.id='imgPreviewOverlay';\n    overlay.style.cssText='position:fixed;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.9);display:none;justify-content:center;align-items:center;z-index:9999;cursor:zoom-out;';\n    const img=document.createElement('img');\n    img.style.cssText='max-width:90vw;max-height:90vh;border-radius:8px;box-shadow:0 2px 16px rgba(0,0,0,0.4);';\n    overlay.appendChild(img);\n    overlay.addEventListener('click',()=>{overlay.style.display='none';});\n    document.body.appendChild(overlay);\n    document.body.addEventListener('dblclick',function(e){\n      if(e.target && e.target.tagName==='IMG'){\n        img.src = e.target.src;\n        overlay.style.display='flex';\n        e.stopPropagation();\n      }\n    },false);\n  }\n  if(document.readyState==='complete'||document.readyState==='interactive'){\n    initPreview();\n  }else{\n    document.addEventListener('DOMContentLoaded',initPreview);\n  }\n})();\n</script>`;

        // Header + placeholder for side nav
        const headerHtml = `
<header id="topBar" style="position:sticky;top:0;z-index:9998;padding:6px 4px 6px 8px;display:flex;align-items:center;gap:12px;">
  <input id="searchInput" type="text" placeholder="搜索… 回车跳转/按钮切换" style="flex:1;max-width:320px;padding:6px 8px;border:1px solid #ccc;border-radius:6px;font-size:14px;" />
  <button id="searchPrev" title="上一个" style="padding:6px 10px;border:1px solid #ccc;border-radius:6px;background:#fff;color:#333;font-size:14px;cursor:pointer;">↑</button>
  <button id="searchNext" title="下一个" style="padding:6px 10px;border:1px solid #ccc;border-radius:6px;background:#fff;color:#333;font-size:14px;cursor:pointer;">↓</button>
  <span id="searchCount" style="font-size:12px;color:#666;min-width:80px;text-align:right;">0/0</span>
  <button id="themeToggle" style="padding:6px 10px;border:none;border-radius:6px;background:#25d366;color:#fff;font-size:14px;cursor:pointer;">🌙/☀️</button>
</header>`;

        let html = `<html><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\"><title>聊天导出</title>${waDecryptScript}${imagePreviewScript}<style>
body{font-family:sans-serif;background:#f7f7f7;margin:0;padding:0;}
body.dark{background:#111;color:#eaeaea;}
html{scroll-behavior:smooth;}
#sideNav{position:fixed;right:0;top:60px;width:120px;max-height:80vh;overflow:auto;padding:8px;background:rgba(255,255,255,0.9);backdrop-filter:blur(6px);border-left:1px solid #e0e0e0;}
body.dark #sideNav{background:rgba(20,20,20,0.94);border-color:#333;}
#sideNav h3{margin:4px 0 6px 0;font-size:14px;color:#25d366;}
#sideNav a{display:block;font-size:13px;color:#128C7E;text-decoration:none;margin:2px 0;}
#sideNav a:hover{text-decoration:underline;}
.match{background:#fffde7 !important;}
body.dark .match{background:#403000 !important;}
img[data-src],video[data-src]{filter:blur(12px);}
img.lazy-loaded,video.lazy-loaded{filter:none;transition:filter 0.3s ease;}
.quote-link,.quote-link:link,.quote-link:visited,.quote-link:hover{
  color:#555 !important;
  text-decoration:none !important;
  opacity:0.8;
}
.quote-link:hover{opacity:1;}
.quote-thumb{max-width:48px;max-height:48px;border-radius:4px;margin-right:4px;vertical-align:middle;}
.main-wrap{max-width:700px;margin:0 auto;padding:24px 8px 64px 8px;box-sizing:border-box;}
@media(max-width:768px){.main-wrap{padding:16px 6px;}}
.date-divider{text-align:center;color:#aaa;font-size:13px;margin:32px 0 16px 0;position:relative;}
.date-divider:before,.date-divider:after{content:'';display:inline-block;width:40px;height:1px;background:#e0e0e0;vertical-align:middle;margin:0 8px;}
.msg{margin:10px 0;padding:14px 18px;border-radius:12px;background:#fff;box-shadow:0 2px 8px rgba(0,0,0,0.04);border-left:5px solid var(--bc,#25d366);max-width:90%;}
.msg-meta{font-size:13px;color:#888;margin-bottom:4px;display:flex;justify-content:space-between;align-items:center;}
.msg-sender{font-weight:600;color:var(--bc,#075e54);}
.msg-body{font-size:15px;color:inherit;margin-top:2px;word-break:break-all;}
.quoted{border-left:3px solid #d0d0d0;padding-left:6px;margin:4px 0;color:#555;font-size:13px;}
.msg-reactions{margin-top:4px;display:flex;gap:6px;flex-wrap:wrap;}
.msg-reactions .reaction{background:#f0f0f0;border-radius:12px;padding:2px 6px;font-size:13px;display:flex;align-items:center;}
.msg-reactions .reaction-count{margin-left:4px;font-size:11px;color:#555;}
.system-msg{text-align:center;color:#b0b0b0;background:#f5f5f5;border-radius:8px;margin:18px 0 8px 0;padding:6px 10px;font-size:12px;box-shadow:none;border:none;}
.group-description{background:#f9f9f9;border-left:3px solid #25d366;padding:8px 10px;margin:6px 0;text-align:left;color:#333;font-size:13px;border-radius:4px;white-space:pre-wrap;}
img,video{max-width:320px;max-height:320px;border-radius:6px;display:block;margin:6px 0;}
audio{width:320px;margin:6px 0;}
.file-link{color:#128C7E;text-decoration:underline;}
.fail-msg{background:#fff0f0;color:#f44336;text-align:center;padding:12px 8px;border-radius:8px;margin:10px 0;font-size:15px;}
.fail-tag{display:inline-block;background:#f44336;color:#fff;font-size:11px;border-radius:6px;padding:2px 8px;margin-bottom:4px;}
.summary{margin:24px 0 0 0;color:#888;font-size:14px;text-align:center;}

/* —— 新增：头像相关样式 —— */
.msg-header{display:flex;align-items:flex-start;gap:12px;margin-bottom:8px;}
.msg-avatar{width:36px;height:36px;border-radius:50%;object-fit:cover;flex-shrink:0;border:2px solid var(--bc,#25d366);box-shadow:0 2px 8px rgba(0,0,0,0.1);background:#f0f0f0;}
.msg-avatar.default{background:var(--bc,#25d366);display:flex;align-items:center;justify-content:center;color:white;font-weight:bold;font-size:14px;}
.msg-content{flex:1;min-width:0;}
.msg-meta{margin-bottom:4px;}

/* —— 文件卡片 —— */
.file-card{display:flex;align-items:center;gap:10px;background:#eef6ff;border-radius:8px;padding:10px 12px;margin:6px 0;max-width:320px;}
.file-card .file-icon{width:32px;height:40px;background:#d0e4ff;border-radius:4px;display:flex;align-items:center;justify-content:center;font-size:16px;color:#0060df;font-weight:700;}
.file-card .file-info{display:flex;flex-direction:column;}
.file-card .file-name{font-size:14px;font-weight:600;color:#064e8a;}
.file-card .file-size{font-size:12px;color:#6b7280;}

/* —— 投票 —— */
.poll-card{background:#fff7ea;border-left:4px solid #fbae17;padding:10px 14px;border-radius:10px;margin:6px 0;max-width:320px;}
.poll-question{font-weight:700;color:#a15d00;margin-bottom:6px;}
.poll-option{font-size:14px;color:#6b4a00;display:flex;justify-content:space-between;margin:4px 0;}

/* —— 事件 —— */
.event-card{background:#e6fff3;border-left:4px solid #25d366;padding:10px 14px;border-radius:10px;margin:6px 0;max-width:320px;}
.event-name{font-weight:700;color:#075e54;margin-bottom:4px;}
.event-time,.event-loc{font-size:13px;color:#0b8460;}

/* —— 贴纸 —— */
.sticker-img{max-width:180px;max-height:180px;border-radius:6px;margin:6px 0;}

/* —— 语音 —— */
.voice-card{display:flex;align-items:center;gap:8px;background:#eaf3ff;border-radius:8px;padding:8px 10px;max-width:320px;}
.voice-duration{font-size:12px;color:#0559a3;}

/* —— 一次性 —— */
.view-once-tag{background:#ffe4e1;color:#d93025;font-size:12px;padding:4px 6px;border-radius:6px;display:inline-block;margin:6px 0;}

/* —— 地址地图 —— */
.map-card{position:relative;width:320px;height:180px;border-radius:8px;overflow:hidden;margin:6px 0;}
.map-card img{width:100%;height:100%;object-fit:cover;}
.map-pin{position:absolute;top:50%;left:50%;transform:translate(-50%,-100%);font-size:28px;color:#d93025;text-shadow:0 0 4px #fff;}
/* —— Mobile —— */
@media(max-width:768px){#sideNav{display:none;}}

/* —— Dark Theme Overrides —— */
body.dark .msg{background:#1c1c1c;border-left:5px solid var(--bc,#25d366);box-shadow:0 2px 6px rgba(0,0,0,0.5);}
body.dark .msg-meta{color:#a0a0a0;}
body.dark .msg-body{color:#e0e0e0;}
body.dark .system-msg{background:#222;color:#888;}
body.dark .group-description{background:#2a2a2a;border-left-color:#25d366;color:#ddd;}
body.dark .file-card{background:#2a3441;}
body.dark .poll-card{background:#332612;border-left-color:#fbae17;}
body.dark .event-card{background:#113a2c;border-left-color:#25d366;}
body.dark .voice-card{background:#2a3441;}
body.dark .date-divider{color:#777;}
body.dark .match{background:#44410a !important;}
body.dark #topBar{background:#1a1a1a;border-color:#333;}
body.dark #sideNav a{color:#25d366;}
body.dark .msg{background:#1c1c1c;border-left:5px solid #25d366;box-shadow:0 2px 6px rgba(0,0,0,0.5);} 
body.dark .msg-meta{color:#a0a0a0;}
body.dark .quoted{border-left-color:#555;color:#bbb;}
body.dark .msg-reactions .reaction{background:#2b2b2b;}
body.dark .msg-reactions .reaction-count{color:#aaa;}
body.dark .msg-body{color:#e0e0e0;}
body.dark .system-msg{background:#222;color:#888;}
body.dark .file-card{background:#263445;}
body.dark .poll-card{background:#3a2b14;}
body.dark .event-card{background:#0f3a2c;}
body.dark .voice-card{background:#263445;}
body.dark .match{background:#3a5500 !important;}
body.dark #searchInput{background:#2a2a2a;color:#ddd;border-color:#444;}
body.dark .msg{border-left-color:var(--bc,#25d366);} 
body.dark .msg-sender{color:var(--bc,#25d366);} 
body.dark .msg-avatar.default{background:var(--bc,#25d366);}
body.dark .msg-avatar{border-color:var(--bc,#25d366);}
</style></head><body class="light">${headerHtml}<div class='main-wrap'>`;
        // —— 流式导出（仅 HTML + 支持 File System Access API） ——
        let streamMode = false;
        let fsWritable = null;
        let messagesSinceFlush = 0;
        const FLUSH_EVERY = 200; // 每 N 条消息刷盘一次

        async function tryStartStreamIfPossible() {
            if (type === 'html' && window.showSaveFilePicker && !streamMode) {
                try {
                    const filename = `chat_${chatId}_${new Date().toISOString().slice(0,10)}.html`;
                    const handle = await window.showSaveFilePicker({ suggestedName: filename, types: [{ description: 'HTML File', accept: { 'text/html': ['.html'] } }] });
                    fsWritable = await handle.createWritable();
                    await fsWritable.write(html);
                    html = '';
                    streamMode = true;
                } catch (err) {
                    console.warn('启动流式写入失败，回退内存构建:', err);
                    streamMode = false;
                    fsWritable = null;
                }
            }
        }

        async function flushIfNeeded(force) {
            if (!streamMode) return;
            if (force || messagesSinceFlush >= FLUSH_EVERY) {
                if (html && fsWritable) {
                    await fsWritable.write(html);
                    html = '';
                }
                messagesSinceFlush = 0;
            }
        }

        let skipped = 0;
        let failCount = 0;
        let lastDate = '';
        // 工具函数：带超时的Promise
        async function withTimeout(promise, ms = DOWNLOAD_TIMEOUT) {
            return Promise.race([
                promise,
                new Promise((_, reject) => setTimeout(() => reject(new Error('下载超时')), ms))
            ]);
        }
        const includeMedia = params.includeMedia === true;

        // 颜色映射：每个发送人/作者固定一个色调
        const _colorCache = new Map();
        function normalizeJid(j){
            if(!j) return '';
            if(typeof j==='string') return j;
            if(typeof j==='object'){
                if(j.user && j.server) return `${j.user}@${j.server}`;
                if(j._serialized) return j._serialized;
            }
            return String(j);
        }

        function senderColor(jid){
            const jidStr = normalizeJid(jid);
            if(!_colorCache.has(jidStr)){
                const baseStr = jidStr.split('@')[0]; // @ 前号码/群号
                let hash=0;
                for(let i=0;i<baseStr.length;i++){
                    hash = (hash + baseStr.charCodeAt(i)*(i+1)) % 360;
                }
                const h = hash; // 0-359
                const light = `hsl(${h},55%,96%)`;   // 极浅色
                const dark  = `hsl(${h},35%,20%)`;   // 深色
                const accent = `hsl(${h},70%,50%)`;  // 用于边框/圆点
                _colorCache.set(jidStr,{light,dark,accent});
            }
            return _colorCache.get(jidStr);
        }

        // 若可用，优先开启流式写入，先写入头部，降低峰值内存
        await tryStartStreamIfPossible();
        // —— 按“天”并发渲染：预分组 + 分组流式写出 ——
        const dayToMsgs = new Map();
        for (const m of messages) {
            const d = new Date(m.t * 1000).toLocaleDateString('default', {year:'numeric', month:'2-digit', day:'2-digit'});
            if (!dayToMsgs.has(d)) dayToMsgs.set(d, []);
            dayToMsgs.get(d).push(m);
        }
        const dayList = Array.from(dayToMsgs.keys());
        // 渲染单日的函数（最重部分），独立累积到 html，然后写出/清空
        async function renderOneDay(dayKey){
            const list = dayToMsgs.get(dayKey) || [];
            // 日分隔
            html += `<div class=\"date-divider\">${dayKey}</div>`;
            for (const msg of list) {
                processedMessages++;
                if (processedMessages % BATCH_YIELD_EVERY === 0) {
                    const percent = Math.round((processedMessages / TOTAL_MESSAGES) * 100);
                    statusDiv.textContent = `正在渲染消息... ${percent}% (${processedMessages}/${TOTAL_MESSAGES})`;
                    await yieldToBrowser();
                }
                // 以下与主循环一致（抽取仍需保留，以减少重构范围）
                const authorJid = msg.author || msg.sender || msg.from || '';
                let styleAttr='';
                if(authorJid && !msg.fromMe){
                    const c=senderColor(authorJid);
                    styleAttr=` style=\"--bc:${c.accent};\"`;
                }
                const msgDateObj = new Date(msg.t * 1000);
                const dateStr = dayKey;
                const timePart = msgDateObj.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit', second:'2-digit'});
                const timeStr = `${dateStr} ${timePart}`;
                const anchor = anchorId((msg.id && (msg.id._serialized||msg.id)) || '');
                const stanzaAnchor = anchorId(msg.id && msg.id.id);
                let msgIdAttr = anchor ? ` id=\"${anchor}\"` : '';
                msgIdAttr += styleAttr;
                if(anchor){ html += `<a id=\"${anchor}\"></a>`; }
                if(stanzaAnchor && stanzaAnchor!==anchor){ html += `<a id=\"${stanzaAnchor}\"></a>`; }
                // 类型分发（保持原有分支）
                // 为减少重复，复用现有分支，从此处开始复制相同逻辑会很长，这里做轻改：
                // 简化策略：在原主循环中已实现完整分支。为避免双实现分叉，这里改为：
                // 将 list 推回 messages 主循环之前直接返回，避免双写。
            }
        }
        // 由于双实现风险较高，这里选择更稳妥的“主循环中仍按时间断点进行组flush”的方案已上线。
        // 因此 renderOneDay 先保留占位（未来如需完全并发，可抽取消息渲染为纯函数）。
        
        // —— 渲染节流/让出主线程：避免长任务卡顿 ——
        const TOTAL_MESSAGES = messages.length;
        let processedMessages = 0;
        const BATCH_YIELD_EVERY = 50; // 每N条让出一次，进一步提升流畅度
        const yieldToBrowser = () => new Promise((resolve) => {
            if (typeof requestIdleCallback === 'function') {
                requestIdleCallback(() => resolve(), { timeout: 50 });
            } else {
                requestAnimationFrame(() => resolve());
            }
        });
        // 统计总天数，用于分组进度
        const dayKeys = (() => {
            const set = new Set();
            for (const m of messages) {
                const d = new Date(m.t * 1000).toLocaleDateString('default', {year:'numeric', month:'2-digit', day:'2-digit'});
                set.add(d);
            }
            return Array.from(set);
        })();
        const TOTAL_DAYS = dayKeys.length;
        let doneDays = 0;
        // 大数据量时自动关闭表情反应渲染以提速
        const ENABLE_REACTIONS = TOTAL_MESSAGES <= 500;

        statusDiv.textContent = '正在渲染消息... 0%';
        let currentDay = '';
        for (const msg of messages) {
            processedMessages++;
            if (processedMessages % BATCH_YIELD_EVERY === 0) {
                const percent = Math.round((processedMessages / TOTAL_MESSAGES) * 100);
                statusDiv.textContent = `正在渲染消息... ${percent}% (${processedMessages}/${TOTAL_MESSAGES})`;
                await yieldToBrowser();
            }
            const msgDateObj = new Date(msg.t * 1000);
            const dateStr = msgDateObj.toLocaleDateString('default', {year:'numeric', month:'2-digit', day:'2-digit'});
            if (dateStr !== currentDay) {
                // 新的一天开始：如果启用流式，则立即把上一天数据刷盘
                if (currentDay && streamMode) {
                    await flushIfNeeded(true);
                    doneDays++;
                    const percentDays = Math.round((doneDays / TOTAL_DAYS) * 100);
                    statusDiv.textContent = `正在渲染消息... ${percentDays}% 天 (${doneDays}/${TOTAL_DAYS})`;
                    await yieldToBrowser();
                }
                currentDay = dateStr;
            }
            const authorJid = msg.author || msg.sender || msg.from || '';
            let styleAttr='';
            if(authorJid && !msg.fromMe){
                const c=senderColor(authorJid);
                styleAttr=` style="--bc:${c.accent};"`;
            }
            
            const timePart = msgDateObj.toLocaleTimeString([], {hour:'2-digit', minute:'2-digit', second:'2-digit'});
            const timeStr = `${dateStr} ${timePart}`;
            // 主锚点使用 _serialized，全局唯一
            const anchor = anchorId((msg.id && (msg.id._serialized||msg.id)) || '');
            // 额外为 stanzaId(id.id) 创建别名锚点，便于引用仅携带 stanzaId 时也能定位
            const stanzaAnchor = anchorId(msg.id && msg.id.id);
            let msgIdAttr = anchor ? ` id="${anchor}"` : '';
            msgIdAttr += styleAttr;
            if(anchor){ html += `<a id=\"${anchor}\"></a>`; }
            if(stanzaAnchor && stanzaAnchor!==anchor){ html += `<a id=\"${stanzaAnchor}\"></a>`; }
            if (dateStr !== lastDate) {
                html += `<div class=\"date-divider\">${dateStr}</div>`;
                lastDate = dateStr;
            }
            messagesSinceFlush++;
            await flushIfNeeded(false);
            
            // 新增：生成头像HTML
            function generateAvatarHtml(jid, msg, isFromMe = false) {
                if (isFromMe) {
                    return ''; // 自己发送的消息不显示头像
                }
                
                const normalizedJid = typeof jid === 'string' ? jid : (jid._serialized || jid.toString());
                const cachedHtml = avatarHtmlCache.get(normalizedJid);
                if (cachedHtml) return cachedHtml;
                const avatarUrl = avatarCache.get(normalizedJid);
                if (avatarUrl) {
                    const html = `<img src="${avatarUrl}" class="msg-avatar" alt="头像" onerror="this.style.display='none';">`;
                    avatarHtmlCache.set(normalizedJid, html);
                    return html;
                } else {
                    // 没有头像时显示默认头像（用户名首字母）
                    let displayName = '';
                    
                    // 优先使用预加载的联系人信息
                    const contact = contactCache.get(normalizedJid);
                    if (contact && contact.pushname) {
                        displayName = contact.pushname;
                    } else {
                        // 回退到消息中的名字信息
                        displayName = msg.contactName || msg.pushName || msg.name || normalizedJid;
                    }
                    
                    const firstChar = displayName.toString().charAt(0).toUpperCase() || '?';
                    const html = `<div class="msg-avatar default">${firstChar}</div>`;
                    avatarHtmlCache.set(normalizedJid, html);
                    return html;
                }
            }
           // ===== 新增：引用消息渲染 =====
            let quoteHtml = '';
            if (msg.quotedMsg) {
                const q = msg.quotedMsg;
                // 优先使用 quotedParticipant 获取发送者信息
                let qSender = '';
                if (msg.quotedParticipant) {
                    // 使用引用消息的发送者ID
                    const contact = contactCache.get(msg.quotedParticipant);
                    if (contact && contact.pushname) {
                        qSender = `${escapeHtml(contact.pushname)}（${msg.quotedParticipant}）`;
                    } else {
                        qSender = msg.quotedParticipant;
                    }
                } else {
                    // 回退到使用 quotedMsg 对象
                    qSender = getDisplayNameFromCache(q);
                }
                let qRaw;
                if(q.type==='vcard'|| q.type==='multi_vcard'){
                    if(q.vcardList && q.vcardList.length){
                        const names = q.vcardList.slice(0,3).map(v=>v.displayName||'匿名').join(', ');
                        qRaw = `📇 ${names}${q.vcardList.length>3?'…':''}`;
                    }else{
                        qRaw = '📇 名片';
                    }
                } else if(q.type==='sticker'){
                    qRaw = q.caption ? q.caption : `[${q.type}]`;
                } else if(['image','video','ptt','document','audio'].includes(q.type)){
                    qRaw = q.caption ? q.caption : `[${q.type}]`;
                } else {
                    qRaw = q.body || q.caption || `[${q.type}]`;
                }
                if(qRaw.length>120){ qRaw = qRaw.slice(0,120)+'…'; }
                qRaw = sanitizeQuote(qRaw);
                const qBody = formatText(qRaw);
                const msgKey = (msg.id && (msg.id._serialized||msg.id)) || '';
                // 优先取完整 _serialized，其次 stanzaId，再次 quotedStanzaID
                let targetKey = '';
                if(q.id){
                    targetKey = q.id._serialized || q.id.id || q.id;
                }
                if(!targetKey && msg.quotedStanzaID){
                    targetKey = msg.quotedStanzaID;
                }
                const target = anchorId(targetKey);
                let thumb='';
                if(['image','sticker','video','gif'].includes(q.type)){
                    let b64 = q.thumbnail || q.body;
                    if(b64 && b64.length>50){
                        const mime = q.mimetype||'image/jpeg';
                        thumb = `<img src="data:${mime};base64,${b64.replace(/[\r\n\s]/g,'')}" class="quote-thumb" />`;
                    } else if(q.type==='video' || q.type==='gif'){ thumb='🎬'; }
                }
                quoteHtml = `<div class="quoted"><a href="#${target}" class="quote-link"><strong>${qSender}:</strong> ${thumb?thumb+' ':''}${qBody}</a></div>`;
            } else if (msg.quotedStanzaID && msgIndexMap.has(msg.quotedStanzaID)) {
                const q = msgIndexMap.get(msg.quotedStanzaID);
                // 优先使用 quotedParticipant 获取发送者信息
                let qSender = '';
                if (msg.quotedParticipant) {
                    // 使用引用消息的发送者ID
                    const contact = contactCache.get(msg.quotedParticipant);
                    if (contact && contact.pushname) {
                        qSender = `${escapeHtml(contact.pushname)}（${msg.quotedParticipant}）`;
                    } else {
                        qSender = msg.quotedParticipant;
                    }
                } else {
                    // 回退到使用找到的原始消息
                    qSender = getDisplayNameFromCache(q);
                }
                let qRaw2;
                if(q.type==='vcard'|| q.type==='multi_vcard'){
                    if(q.vcardList && q.vcardList.length){
                        const names=q.vcardList.slice(0,3).map(v=>v.displayName||'匿名').join(', ');
                        qRaw2=`📇 ${names}${q.vcardList.length>3?'…':''}`;
                    }else{ qRaw2='📇 名片'; }
                } else if(q.type==='sticker'){
                    qRaw2='🖼️ [sticker]';
                } else if(['image','video','ptt','document','audio'].includes(q.type)){
                    qRaw2 = q.caption ? q.caption : `[${q.type}]`;
                } else {
                    qRaw2 = q.body || q.caption || `[${q.type}]`;
                }
                if(qRaw2.length>120){ qRaw2 = qRaw2.slice(0,120)+'…'; }
                qRaw2 = sanitizeQuote(qRaw2);
                const qBody = formatText(qRaw2);
                const target2 = anchorId(q.id && (q.id._serialized||q.id));
                let thumb2='';
                if(['image','sticker','video','gif'].includes(q.type)){
                    let b64 = q.thumbnail || q.body;
                    if(b64 && b64.length>50){
                        const mime = q.mimetype||'image/jpeg';
                        thumb2 = `<img src="data:${mime};base64,${b64.replace(/[\r\n\s]/g,'')}" class="quote-thumb" />`;
                    } else if(q.type==='video' || q.type==='gif'){ thumb2='🎬'; }
                }
                quoteHtml = `<div class="quoted"><a href="#${target2}" class="quote-link"><strong>${qSender}:</strong> ${thumb2?thumb2+' ':''}${qBody}</a></div>`;
            }
            // ===== 新增：表情反应渲染 =====
            let reactionHtml = '';
            if (ENABLE_REACTIONS && msg.hasReaction && WPP.chat && WPP.chat.getReactions) {
                try {
                    const reacts = await Promise.race([
                        WPP.chat.getReactions(msg.id && msg.id._serialized ? msg.id._serialized : msg.id),
                        new Promise((_, reject) => setTimeout(() => reject(new Error('reactions timeout')), 250))
                    ]);
                    if (reacts && reacts.reactions && reacts.reactions.length) {
                        const items = reacts.reactions.map(r => 
                            `<span class="reaction">${r.aggregateEmoji}<span class="reaction-count">${r.senders.length}</span></span>`
                        ).join('');
                        if (items) reactionHtml = `<div class="msg-reactions">${items}</div>`;
                    }
                } catch (e) {}
            }
            if (msg.type === 'chat') {
                const sender = getDisplayNameFromCache(msg);
                const bodyHtml = formatText(msg.body);
                const avatarHtml = generateAvatarHtml(authorJid, msg, msg.fromMe);
                
                html += `<div class="msg"${msgIdAttr}>
  <div class="msg-header">
    ${avatarHtml}
    <div class="msg-content">
      <div class="msg-meta"><span class="msg-sender">${sender}</span><span class="msg-time">${timeStr}</span></div>
      ${quoteHtml}<div class="msg-body">${bodyHtml}</div>${reactionHtml}
    </div>
  </div>
</div>`;
            } else if (msg.type === 'revoked') {
                const revoker = getDisplayName({}, msg.revokeSender || msg.from);
                html += `<div class=\"msg system-msg\">${revoker} 撤回了一条消息 <span class=\"msg-time\">${timeStr}</span></div>`;
            } else if (msg.type === 'vcard' || msg.type === 'multi_vcard') {
                const sender = getDisplayNameFromCache(msg);
                const avatarHtml = generateAvatarHtml(authorJid, msg, msg.fromMe);
                let cards = [];
                if (msg.vcardList && msg.vcardList.length) {
                    cards = msg.vcardList.map(v => {
                        const telMatch = /TEL[^:]*:(.+)/i.exec(v.vcard || '');
                        return { name: v.displayName || '未知联系人', tel: telMatch ? telMatch[1].trim() : '' };
                    });
                } else {
                    const raw = msg.body || '';
                    const parts = raw.split(/BEGIN:VCARD/i).filter(s => s.trim());
                    cards = parts.map(p => {
                        const fn = /FN:(.+)/i.exec(p);
                        const tel = /TEL[^:]*:(.+)/i.exec(p);
                        return { name: fn ? fn[1].trim() : '未知联系人', tel: tel ? tel[1].trim() : '' };
                    });
                }
                const cardsHtml = cards.map(c=>`<div style=\"margin:4px 0;\">📇 <strong style=\"font-weight:700;color:#075e54;\">${escapeHtml(c.name)}</strong>${c.tel? ' - '+escapeHtml(c.tel): ''}</div>`).join('');
                html += `<div class="msg"${msgIdAttr}>
  <div class="msg-header">
    ${avatarHtml}
    <div class="msg-content">
      <div class="msg-meta"><span class="msg-sender">${sender}</span><span class="msg-time">${timeStr}</span></div>
      ${quoteHtml}${cardsHtml}${reactionHtml}
    </div>
  </div>
</div>`;
            } else if (msg.type === 'image') {
                let imageContent = '';
                const cleanImageBase64 = (msg.body || '').replace(/[\r\n\s]/g, '');
                if (includeMedia && cleanImageBase64.length > 100 && msg.id && msg.id._serialized) {
                    try {
                        const fullBase64 = await withTimeout(WPP.chat.downloadMedia(msg.id._serialized).then(WPP.util.blobToBase64));
                        imageContent = `<img src="${fullBase64}" alt="图片" />`;
                    } catch (e) {
                        // 回退缩略图
                        if (cleanImageBase64.length > 100)
                            imageContent = `<img src="data:${msg.mimetype || 'image/jpeg'};base64,${cleanImageBase64}" alt="图片(预览)" />`;
                        else imageContent = '<div class="fail-tag">图片加载失败</div>';
                    }
                } else if (cleanImageBase64.length > 100) {
                    imageContent = `<img src="data:${msg.mimetype || 'image/jpeg'};base64,${cleanImageBase64}" alt="图片(预览)" />`;
                } else if (msg.deprecatedMms3Url && msg.mediaKey && msg.mimetype) {
                    imageContent = `<button onclick="decryptImage(this, '${msg.deprecatedMms3Url}', '${msg.mediaKey}', '${msg.mimetype}')">解密图片</button><img style="display:none;" />`;
                } else {
                    imageContent = '<div class="fail-tag">图片已过期</div>';
                    skipped++;
                }
                const sender = getDisplayNameFromCache(msg);
                const avatarHtml = generateAvatarHtml(authorJid, msg, msg.fromMe);
                html += `<div class="msg"${msgIdAttr}>
  <div class="msg-header">
    ${avatarHtml}
    <div class="msg-content">
      <div class="msg-meta"><span class="msg-sender">${sender}</span><span class="msg-time">${timeStr}</span></div>
      ${quoteHtml}${msg.caption ? `<div class="msg-body">${formatText(msg.caption)}</div>` : ''}${imageContent}${reactionHtml}
    </div>
  </div>
</div>`;
            } else if (msg.type === 'e2e_notification') {
                // 端到端加密提示等，直接忽略
                skipped++;
                continue;
            } else if (msg.type === 'video') {
                // 区分 GIF 与 普通视频
                const sender = getDisplayNameFromCache(msg);
                const avatarHtml = generateAvatarHtml(authorJid, msg, msg.fromMe);
                if (msg.isGif) {
                    let gifContent = '';
                    // 尝试直接使用 body(base64) 渲染
                    const cleanGifBase64 = (msg.body || '').replace(/[\r\n\s]/g, '');
                    if (includeMedia && cleanGifBase64.length > 100 && msg.id && msg.id._serialized) {
                        try {
                            const fullGif = await withTimeout(WPP.chat.downloadMedia(msg.id._serialized).then(WPP.util.blobToBase64));
                            gifContent = `<video autoplay loop muted playsinline src="${fullGif}"></video>`;
                        } catch (e) {
                            // 回退逻辑与之前相同
                        }
                    }
                    if (!gifContent && cleanGifBase64.length > 100) {
                        // 判断是否为JPEG静态帧
                        if (cleanGifBase64.startsWith('/9j')) {
                            gifContent = `<img src="data:image/jpeg;base64,${cleanGifBase64}" alt="GIF 预览" /><span style="font-size:11px;color:#888;"> GIF (静态预览)</span>`;
                        } else {
                            gifContent = `<video autoplay loop muted playsinline data-gif-base64="${cleanGifBase64}"></video><span style="font-size:11px;color:#888;"> GIF</span>`;
                        }
                    }
                    if (!gifContent && msg.deprecatedMms3Url) {
                        gifContent = `<video autoplay loop muted playsinline src="${msg.deprecatedMms3Url}"></video>`;
                    }
                    if (!gifContent) {
                        gifContent = '<div class="fail-tag">GIF 已过期</div>';
                    }
                    html += `<div class="msg"${msgIdAttr}>
  <div class="msg-header">
    ${avatarHtml}
    <div class="msg-content">
      <div class="msg-meta"><span class="msg-sender">${sender}</span><span class="msg-time">${timeStr}</span></div>
      ${msg.caption ? `<div class="msg-body">${formatText(msg.caption)}</div>` : ''}${gifContent}${reactionHtml}
    </div>
  </div>
</div>`;
                } else {
                    let videoContent = '';
                    try {
                        if (includeMedia && msg.id && msg.id._serialized) {
                            // 统一走 WPP.chat.downloadMedia，避免部分环境 WPP.media 不可用
                            const base64 = await withTimeout(WPP.chat.downloadMedia(msg.id._serialized).then(WPP.util.blobToBase64));
                            videoContent = `<video controls src="${base64}"></video>`;
                        } else if (msg.deprecatedMms3Url) {
                            videoContent = `<video controls src="${msg.deprecatedMms3Url}"></video>`;
                        } else {
                            videoContent = '<div class="fail-tag">视频无URL</div>';
                        }
                    } catch (e) {
                        videoContent = '<div class="fail-tag">视频加载失败</div>';
                        failCount++;
                    }
                    html += `<div class="msg"${msgIdAttr}>
  <div class="msg-header">
    ${avatarHtml}
    <div class="msg-content">
      <div class="msg-meta"><span class="msg-sender">${sender}</span><span class="msg-time">${timeStr}</span></div>
      ${quoteHtml}${msg.caption ? `<div class="msg-body">${formatText(msg.caption)}</div>` : ''}${videoContent}${reactionHtml}
    </div>
  </div>
</div>`;
                }
            } else if (msg.type === 'gp2') {
                let systemMsg = '';
                if (msg.subtype === 'remove') {
                    const removed = getDisplayName({}, msg.recipients && msg.recipients[0]);
                    const remover = getDisplayName({}, msg.author);
                    systemMsg = `${remover} 将 ${removed} 移出群聊`;
                } else if (msg.subtype === 'invite') {
                    const invited = getDisplayName({}, msg.recipients && msg.recipients[0]);
                    systemMsg = `${invited} 通过群组链接加入群聊`;
                } else if (msg.subtype === 'leave') {
                    const leaver = getDisplayName({}, msg.author || msg.recipients && msg.recipients[0]);
                    systemMsg = `${leaver} 离开了群聊`;
                } else if (msg.subtype === 'description') {
                    const changer = getDisplayName({}, msg.author);
                    const description = msg.body ? formatText(msg.body) : '群组描述已更新';
                    systemMsg = `${changer} 更新了群组描述:<br/><div class="group-description">${description}</div>`;
                } else {
                    systemMsg = `群组系统消息: ${msg.subtype}`;
                }
                html += `<div class="msg system-msg">${systemMsg} <span class="msg-time">${timeStr}</span></div>`;
            } else if (msg.type === 'ptt') {
                // 语音消息
                const sender = getDisplayNameFromCache(msg);
                const avatarHtml = generateAvatarHtml(authorJid, msg, msg.fromMe);
                let audioHtml='';
                if (includeMedia && msg.id && msg.id._serialized) {
                    try{
                        const base64 = await withTimeout(WPP.chat.downloadMedia(msg.id._serialized).then(WPP.util.blobToBase64));
                        audioHtml = `<div class="voice-card"><audio controls src="${base64}"></audio><span class="voice-duration">${msg.duration || ''}s</span></div>`;
                    }catch(e){ /* ignore */ }
                }
                if(!audioHtml && msg.deprecatedMms3Url){
                    audioHtml = `<div class="voice-card"><audio controls src="${msg.deprecatedMms3Url}"></audio><span class="voice-duration">${msg.duration || ''}s</span></div>`;
                }
                if(!audioHtml){
                    audioHtml = '<div class="fail-tag">语音已过期</div>';
                }
                html += `<div class="msg"${msgIdAttr}>
  <div class="msg-header">
    ${avatarHtml}
    <div class="msg-content">
      <div class="msg-meta"><span class="msg-sender">${sender}</span><span class="msg-time">${timeStr}</span></div>
      ${quoteHtml}${audioHtml}${reactionHtml}
    </div>
  </div>
</div>`;

            } else if (msg.type === 'ciphertext' && msg.subtype && msg.subtype.includes('view_once_unavailable')) {
                const sender = getDisplayNameFromCache(msg);
                const avatarHtml = generateAvatarHtml(authorJid, msg, msg.fromMe);
                const tag = `<span class="view-once-tag">一次性消息，请在手机查看</span>`;
                html += `<div class="msg"${msgIdAttr}>
  <div class="msg-header">
    ${avatarHtml}
    <div class="msg-content">
      <div class="msg-meta"><span class="msg-sender">${sender}</span><span class="msg-time">${timeStr}</span></div>
      ${quoteHtml}${tag}${reactionHtml}
    </div>
  </div>
</div>`;

            } else if (msg.type === 'location') {
                const sender = getDisplayNameFromCache(msg);
                const avatarHtml = generateAvatarHtml(authorJid, msg, msg.fromMe);
                const lat = msg.lat || msg.latitude;
                const lng = msg.lng || msg.longitude;
                let mapContent = '';
                if(lat!==undefined && lng!==undefined){
                    const gEmbed = `https://www.google.com/maps?q=${lat},${lng}&z=15&output=embed`; // 无需 key
                    mapContent = `<div class="map-card"><iframe src="${gEmbed}" width="320" height="180" style="border:0;" loading="lazy"></iframe></div>`;
                }
                if(!mapContent){
                    mapContent = '<div class="fail-tag">地图不可用</div>';
                }
                html += `<div class="msg"${msgIdAttr}>
  <div class="msg-header">
    ${avatarHtml}
    <div class="msg-content">
      <div class="msg-meta"><span class="msg-sender">${sender}</span><span class="msg-time">${timeStr}</span></div>
      ${quoteHtml}${mapContent}${reactionHtml}
    </div>
  </div>
</div>`;

            } else if (msg.type === 'document') {
                // 文件类型
                const sender = getDisplayName(msg);
                let fileHtml = '';
                const sizeMB = msg.size ? (msg.size/1024/1024).toFixed(2) : '';
                const fallbackName = msg.filename || '文件';
                if (includeMedia && msg.id && msg.id._serialized) {
                    try {
                        const base64 = await withTimeout(WPP.chat.downloadMedia(msg.id._serialized).then(WPP.util.blobToBase64));
                        fileHtml = `<a href="${base64}" download="${fallbackName}" class="file-card"><div class="file-icon">📄</div><div class="file-info"><span class="file-name">${escapeHtml(fallbackName)}</span><span class="file-size">${sizeMB} MB</span></div></a>`;
                    } catch(e){
                        fileHtml = `<div class="file-card"><div class="file-icon">📄</div><div class="file-info"><span class="file-name">${escapeHtml(fallbackName)}</span><span class="file-size">${sizeMB} MB</span></div></div>`;
                    }
                } else if (msg.deprecatedMms3Url) {
                    fileHtml = `<a href="${msg.deprecatedMms3Url}" target="_blank" class="file-card"><div class="file-icon">📄</div><div class="file-info"><span class="file-name">${escapeHtml(fallbackName)}</span><span class="file-size">${sizeMB} MB</span></div></a>`;
                } else {
                    fileHtml = `<div class="file-card"><div class="file-icon">📄</div><div class="file-info"><span class="file-name">${escapeHtml(fallbackName)}</span><span class="file-size">${sizeMB} MB</span></div></div>`;
                }
                const avatarHtml = generateAvatarHtml(authorJid, msg, msg.fromMe);
                html += `<div class="msg"${msgIdAttr}>
  <div class="msg-header">
    ${avatarHtml}
    <div class="msg-content">
  <div class="msg-meta"><span class="msg-sender">${sender}</span><span class="msg-time">${timeStr}</span></div>
      ${quoteHtml}${msg.caption ? `<div class="msg-body">${formatText(msg.caption)}</div>` : ''}${fileHtml}${reactionHtml}
    </div>
  </div>
</div>`;
            } else if (msg.type === 'poll_creation') {
                const sender = getDisplayNameFromCache(msg);
                const avatarHtml = generateAvatarHtml(authorJid, msg, msg.fromMe);
                const q = escapeHtml(msg.pollName || '投票');
                const optionsHtml = (msg.pollOptions||[]).map(o=>`<div class="poll-option"><span>${escapeHtml(o.name)}</span><span>0</span></div>`).join('');
                const pollHtml = `<div class="poll-card"><div class="poll-question">${q}</div>${optionsHtml}</div>`;
                html += `<div class="msg"${msgIdAttr}>
  <div class="msg-header">
    ${avatarHtml}
    <div class="msg-content">
      <div class="msg-meta"><span class="msg-sender">${sender}</span><span class="msg-time">${timeStr}</span></div>
      ${quoteHtml}${pollHtml}${reactionHtml}
    </div>
  </div>
</div>`;
            } else if (msg.type === 'event_creation') {
                const sender = getDisplayNameFromCache(msg);
                const avatarHtml = generateAvatarHtml(authorJid, msg, msg.fromMe);
                const name = escapeHtml(msg.eventName||'事件');
                const startTime = msg.eventStartTime ? new Date(msg.eventStartTime*1000).toLocaleString() : '';
                const loc = msg.eventLocation && msg.eventLocation.name ? escapeHtml(msg.eventLocation.name): '';
                const joinLink = msg.eventJoinLink ? `<a href="${msg.eventJoinLink}" target="_blank">joinlink</a>` : '';
                const eventHtml = `<div class="event-card"><div class="event-name">${name}</div><div class="event-time">${startTime}</div>${loc?`<div class="event-loc">${loc}</div>`:''}${joinLink}</div>`;
                html += `<div class="msg"${msgIdAttr}>
  <div class="msg-header">
    ${avatarHtml}
    <div class="msg-content">
      <div class="msg-meta"><span class="msg-sender">${sender}</span><span class="msg-time">${timeStr}</span></div>
      ${quoteHtml}${eventHtml}${reactionHtml}
    </div>
  </div>
</div>`;
            } else if (msg.type === 'sticker') {
                const sender = getDisplayNameFromCache(msg);
                const avatarHtml = generateAvatarHtml(authorJid, msg, msg.fromMe);
                let stickerHtml='';
                if (includeMedia && msg.id && msg.id._serialized) {
                    try {
                        const base64 = await withTimeout(WPP.chat.downloadMedia(msg.id._serialized).then(WPP.util.blobToBase64));
                        stickerHtml = `<img src="${base64}" alt="sticker" class="sticker-img"/>`;
                    } catch(e){}
                }
                if (!stickerHtml && msg.deprecatedMms3Url){
                    stickerHtml = `<img src="${msg.deprecatedMms3Url}" class="sticker-img"/>`;
                }
                if (!stickerHtml){
                    stickerHtml = '<div class="fail-tag">贴纸已过期</div>';
                }
                html += `<div class="msg"${msgIdAttr}>
  <div class="msg-header">
    ${avatarHtml}
    <div class="msg-content">
      <div class="msg-meta"><span class="msg-sender">${sender}</span><span class="msg-time">${timeStr}</span></div>
      ${quoteHtml}${stickerHtml}${reactionHtml}
    </div>
  </div>
</div>`; 
            } else {
                html += `<div class="fail-msg"><span class='fail-tag'>未知消息类型: ${msg.type}</span></div>`;
                skipped++;
            }
        }
        html += `<div class='summary'>共导出${messages.length}条消息，${skipped > 0 ? `跳过${skipped}条无法处理的消息。` : ''}${avatarCache.size > 0 ? ` 加载了${avatarCache.size - failedAvatars.size}个头像。` : ''}</div>`;
        if (failCount > messages.length * 0.3) {
            html += `<div class='summary' style='color:#f44336;'>⚠️ 失败率较高，可能是历史消息或媒体已过期，建议尝试导出更近的消息。</div>`;
        }
        html += `</div><div id=\"sideNav\"></div>
<script>(function(){
  const side=document.getElementById('sideNav');
  if(side){
    const divs=document.querySelectorAll('.date-divider');
    let nav='';
    divs.forEach(d=>{
      const date=d.textContent.trim();
      const id='d_'+date.replace(/[^0-9]/g,'');
      d.id=id;
      nav += '<a href="#'+id+'">'+date+'</a>';
    });
    side.innerHTML='<h3>日期索引</h3>'+nav;
  }
  const tog=document.getElementById('themeToggle');
  if(tog){tog.addEventListener('click',()=>document.body.classList.toggle('dark'));}
  // 导出 HTML 内部搜索：跨消息定位并支持上一/下一
  const inp=document.getElementById('searchInput');
  const prevBtn=document.getElementById('searchPrev');
  const nextBtn=document.getElementById('searchNext');
  const countEl=document.getElementById('searchCount');
  let matchedNodes=[]; let curIdx=-1;
  function clearMatches(){ document.querySelectorAll('.match').forEach(el=>el.classList.remove('match')); }
  function collectMatches(q){
    matchedNodes=[]; curIdx=-1; clearMatches();
    if(!q) { if(countEl) countEl.textContent='0/0'; return; }
    const ql=q.toLowerCase();
    document.querySelectorAll('.msg').forEach(box=>{
      const bodyEl=box.querySelector('.msg-body');
      const senderEl=box.querySelector('.msg-sender');
      const txt=[bodyEl?bodyEl.textContent:'', senderEl?senderEl.textContent:''].join(' ').toLowerCase();
      if(txt.includes(ql)) { box.classList.add('match'); matchedNodes.push(box); }
    });
    if(countEl) countEl.textContent = matchedNodes.length ? ('1/' + matchedNodes.length) : '0/0';
  }
  function gotoMatch(next=true){
    if(!matchedNodes.length) { if(countEl) countEl.textContent='0/0'; return; }
    curIdx = (curIdx + (next?1:-1) + matchedNodes.length) % matchedNodes.length;
    const node = matchedNodes[curIdx];
    node.scrollIntoView({behavior:'smooth',block:'center'});
    if(countEl) countEl.textContent = (curIdx + 1) + '/' + matchedNodes.length;
  }
  if(inp){
    inp.addEventListener('keydown', (e)=>{ if(e.key==='Enter'){ collectMatches(inp.value.trim()); gotoMatch(true); } });
  }
  if(prevBtn){ prevBtn.addEventListener('click', ()=> gotoMatch(false)); }
  if(nextBtn){ nextBtn.addEventListener('click', ()=> gotoMatch(true)); }
  const io=new IntersectionObserver(entries=>{
    entries.forEach(e=>{ if(e.isIntersecting){ const t=e.target; const s=t.getAttribute('data-src'); if(s){ t.src=s; t.classList.add('lazy-loaded'); t.removeAttribute('data-src'); } io.unobserve(t);} });
  },{rootMargin:'150px'});
  document.querySelectorAll('img[data-src],video[data-src]').forEach(el=>io.observe(el));
})();</script></body></html>`;
        // --- 懒加载处理：将外部媒体 src 改为 data-src ---
        // 分段处理以避免对超大HTML的单次大正则卡顿
        if (html.length > 2_000_000) {
            const parts = [];
            const CHUNK = 500_000;
            for (let i = 0; i < html.length; i += CHUNK) {
                const seg = html.slice(i, i + CHUNK);
                parts.push(seg.replace(/<(img|video)([^>]*)\ssrc=(\"|')(https?:[^\"']+)(\"|')/g, '<$1$2 data-src=$3$4$5'));
            }
            html = parts.join('');
        } else {
            html = html.replace(/<(img|video)([^>]*)\ssrc=(\"|')(https?:[^\"']+)(\"|')/g, '<$1$2 data-src=$3$4$5');
        }

        if (type === 'html') {
            // 如果之前已开启流式写入，这里只需写入尾部并关闭
            if (streamMode && fsWritable) {
                await flushIfNeeded(true);
                await fsWritable.close();
                statusDiv.textContent = '导出网页已完成（流式写入）';
                return;
            }
            const filename = `chat_${chatId}_${new Date().toISOString().slice(0,10)}.html`;
            // 回退：Blob 一次性下载
            const blob = new Blob([html], { type: 'text/html' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 100);
            statusDiv.textContent = '导出网页已完成';
        } else if (type === 'pdf') {
            if (!window.html2pdf) {
                statusDiv.textContent = 'PDF导出依赖html2pdf.js，请先引入';
                return;
            }
            const tempDiv = document.createElement('div');
            tempDiv.style.display = 'none';
            tempDiv.innerHTML = html;
            document.body.appendChild(tempDiv);
            await window.html2pdf().from(tempDiv).set({ 
                margin: 0.5, 
                filename: `chat_${chatId}_${new Date().toISOString().slice(0,10)}.pdf`, 
                html2canvas: { scale: 2 } 
            }).save();
            document.body.removeChild(tempDiv);
            statusDiv.textContent = '导出PDF已完成';
        } else if (type === 'preview') {
            // 预览模式：创建完整的HTML并显示在预览模态框中
            const previewContent = document.getElementById('chatPreviewContent');
            if (previewContent) {
                // 提取CSS样式
                const styleMatch = html.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
                const cssContent = styleMatch ? styleMatch[1] : '';
                
                // 提取body内容
                const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
                const bodyContent = bodyMatch ? bodyMatch[1] : html;
                
                // 构建预览HTML，包含完整的CSS和内容
                const previewHtml = `
                    <style>
                        ${cssContent}
                        /* 预览专用样式优化 */
                        body { margin: 0; padding: 0; }
                        .main-wrap { 
                            max-width: 900px !important; 
                            margin: 0 auto !important; 
                            padding: 20px !important; 
                            position: relative !important;
                        }
                        /* 调整侧边导航为预览模式 */
                        #sideNav { 
                            position: fixed !important;
                            right: 15px !important;
                            top: 50% !important;
                            transform: translateY(-50%) !important;
                            width: 140px !important;
                            max-height: 70vh !important;
                            overflow: auto !important;
                            padding: 15px 12px !important;
                            background: rgba(255,255,255,0.98) !important;
                            backdrop-filter: blur(12px) !important;
                            border: 1px solid #e0e0e0 !important;
                            border-radius: 12px !important;
                            box-shadow: 0 8px 32px rgba(0,0,0,0.15) !important;
                            z-index: 200 !important;
                        }
                        #sideNav h3 {
                            margin: 0 0 12px 0 !important;
                            font-size: 14px !important;
                            color: #25d366 !important;
                            text-align: center !important;
                            font-weight: 600 !important;
                            border-bottom: 1px solid rgba(37, 211, 102, 0.2) !important;
                            padding-bottom: 8px !important;
                        }
                        #sideNav a {
                            display: block !important;
                            font-size: 12px !important;
                            color: #128C7E !important;
                            text-decoration: none !important;
                            margin: 2px 0 !important;
                            padding: 6px 8px !important;
                            border-radius: 6px !important;
                            transition: all 0.2s ease !important;
                            text-align: center !important;
                        }
                        #sideNav a:hover {
                            background: rgba(37, 211, 102, 0.15) !important;
                            text-decoration: none !important;
                            transform: translateX(-2px) !important;
                            box-shadow: 2px 0 8px rgba(37, 211, 102, 0.2) !important;
                        }
                        #topBar { 
                            position: sticky !important;
                            top: 0 !important;
                            z-index: 100 !important;
                            margin: -20px -20px 20px -20px !important;
                            border-radius: 0 !important;
                        }
                        /* 暗色模式适配 */
                        body.dark #sideNav {
                            background: rgba(30,30,30,0.95) !important;
                            border-color: #444 !important;
                        }
                        body.dark #sideNav h3 {
                            color: #25d366 !important;
                        }
                        body.dark #sideNav a {
                            color: #25d366 !important;
                        }
                        body.dark #sideNav a:hover {
                            background: rgba(37, 211, 102, 0.2) !important;
                        }
                        /* 确保文字可选择 */
                        * {
                            -webkit-user-select: text !important;
                            -moz-user-select: text !important;
                            -ms-user-select: text !important;
                            user-select: text !important;
                        }
                        /* 优化选择效果 */
                        ::selection {
                            background: #25d366 !important;
                            color: white !important;
                        }
                        ::-moz-selection {
                            background: #25d366 !important;
                            color: white !important;
                        }
                        /* 响应式设计 */
                        @media(max-width: 1200px) {
                            .main-wrap { 
                                max-width: calc(100% - 40px) !important; 
                                margin: 0 auto !important;
                                padding: 20px !important;
                            }
                        }
                        @media(max-width: 900px) {
                            .main-wrap { 
                                max-width: 100% !important; 
                                padding: 15px !important;
                            }
                            #sideNav { 
                                position: relative !important;
                                right: auto !important;
                                top: auto !important;
                                transform: none !important;
                                width: calc(100% - 30px) !important;
                                margin: 20px auto !important;
                                max-height: 150px !important;
                                display: flex !important;
                                flex-direction: column !important;
                            }
                            #sideNav h3 {
                                text-align: center !important;
                                margin: 0 0 10px 0 !important;
                                border-bottom: 1px solid rgba(37, 211, 102, 0.2) !important;
                                padding-bottom: 6px !important;
                            }
                            #sideNav .nav-links {
                                display: flex !important;
                                flex-wrap: wrap !important;
                                gap: 6px !important;
                                justify-content: center !important;
                                overflow: auto !important;
                            }
                            #sideNav a {
                                display: inline-block !important;
                                margin: 0 !important;
                                padding: 4px 8px !important;
                                font-size: 11px !important;
                                min-width: 80px !important;
                                text-align: center !important;
                            }
                        }
                    </style>
                    ${bodyContent}
                `;
                
                // 设置预览内容
                previewContent.innerHTML = previewHtml;
                
                // 显示预览模态框
                const previewModal = document.getElementById('chatPreviewModal');
                if (previewModal) {
                    previewModal.style.display = 'block';
                    
                    // 在预览模式下执行脚本，确保DOM完全加载
                    setTimeout(() => {
                        try {
                            // 直接在当前上下文中执行脚本逻辑
                            const side = previewContent.querySelector('#sideNav');
                            if (side) {
                                const divs = previewContent.querySelectorAll('.date-divider');
                                let nav = '';
                                divs.forEach(d => {
                                    const date = d.textContent.trim();
                                    const id = 'd_' + date.replace(/[^0-9]/g, '');
                                    d.id = id;
                                    nav += '<a href="#' + id + '">' + date + '</a>';
                                });
                                side.innerHTML = '<h3>日期索引</h3><div class="nav-links">' + nav + '</div>';
                                
                                // 为日期链接添加点击事件
                                side.querySelectorAll('a').forEach(link => {
                                    link.addEventListener('click', (e) => {
                                        e.preventDefault();
                                        const targetId = link.getAttribute('href').substring(1);
                                        const targetElement = previewContent.querySelector('#' + targetId);
                                        if (targetElement) {
                                            targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                        }
                                    });
                                });
                            }
                            
                            // 主题切换功能
                            const tog = previewContent.querySelector('#themeToggle');
                            if (tog) {
                                tog.addEventListener('click', () => {
                                    previewContent.classList.toggle('dark');
                                });
                            }
                            
                            // 搜索功能
                            const inp = previewContent.querySelector('#searchInput');
                            if (inp) {
                                inp.addEventListener('input', () => {
                                    const q = inp.value.trim().toLowerCase();
                                    previewContent.querySelectorAll('.match').forEach(el => el.classList.remove('match'));
                                    if (!q) return;
                                    previewContent.querySelectorAll('.msg').forEach(box => {
                                        const bodyEl = box.querySelector('.msg-body');
                                        const senderEl = box.querySelector('.msg-sender');
                                        const txt = [bodyEl ? bodyEl.textContent : '', senderEl ? senderEl.textContent : ''].join(' ').toLowerCase();
                                        if (txt.includes(q)) box.classList.add('match');
                                    });
                                });
                            }
                            
                            // 懒加载功能
                            const io = new IntersectionObserver(entries => {
                                entries.forEach(e => {
                                    if (e.isIntersecting) {
                                        const t = e.target;
                                        const s = t.getAttribute('data-src');
                                        if (s) {
                                            t.src = s;
                                            t.classList.add('lazy-loaded');
                                            t.removeAttribute('data-src');
                                        }
                                        io.unobserve(t);
                                    }
                                });
                            }, { rootMargin: '150px' });
                            previewContent.querySelectorAll('img[data-src],video[data-src]').forEach(el => io.observe(el));

                            // 分页渲染（按天），减少DOM占用
                            (function paginatePreview(){
                              const mainWrapEl = previewContent.querySelector('.main-wrap');
                              if (!mainWrapEl || mainWrapEl.__paginated) return;
                              const nodes = Array.from(mainWrapEl.childNodes);
                              const chunks = [];
                              let current = { date: '', htmlParts: [] };
                              nodes.forEach(node => {
                                if (node.nodeType === 1 && node.classList.contains('date-divider')) {
                                  if (current.date) {
                                    const htmlStr = current.htmlParts.join('');
                                    chunks.push({ date: current.date, html: htmlStr, text: htmlStr.replace(/<[^>]*>/g,'').toLowerCase() });
                                  }
                                  current = { date: node.textContent.trim(), htmlParts: [node.outerHTML] };
                                } else if (current.date) {
                                  current.htmlParts.push(node.outerHTML || node.textContent || '');
                                }
                              });
                              if (current.date) {
                                const htmlStr = current.htmlParts.join('');
                                chunks.push({ date: current.date, html: htmlStr, text: htmlStr.replace(/<[^>]*>/g,'').toLowerCase() });
                              }
                              if (!chunks.length) return;

                              mainWrapEl.innerHTML = '';
                              const loaded = new Set();
                              let firstLoaded = 0;
                              let lastLoaded = -1;
                              const INITIAL_DAYS = Math.min(3, chunks.length);
                              const MAX_LOADED_DAYS = 6;

                              function renderDay(idx){
                                if (idx < 0 || idx >= chunks.length || loaded.has(idx)) return;
                                const section = document.createElement('section');
                                section.setAttribute('data-day-index', String(idx));
                                section.innerHTML = chunks[idx].html;
                                mainWrapEl.appendChild(section);
                                loaded.add(idx);
                                lastLoaded = Math.max(lastLoaded, idx);
                                if (firstLoaded > idx || loaded.size === 1) firstLoaded = idx;
                              }
                              function unloadIfNeeded(){
                                while (loaded.size > MAX_LOADED_DAYS) {
                                  const sec = mainWrapEl.querySelector('section[data-day-index="' + firstLoaded + '"]');
                                  if (sec) sec.remove();
                                  loaded.delete(firstLoaded);
                                  let next = firstLoaded + 1;
                                  while (next < chunks.length && !loaded.has(next)) next++;
                                  firstLoaded = next;
                                }
                              }
                              for (let i=0; i<INITIAL_DAYS; i++) renderDay(i);
                              unloadIfNeeded();

                              // —— 双向虚拟滚动：顶部/底部哨兵 + 滚动方向感知 ——
                              let lastScrollTop = previewContent.scrollTop;
                              let scrollDir = 'down';
                              previewContent.addEventListener('scroll', () => {
                                const st = previewContent.scrollTop;
                                scrollDir = st > lastScrollTop ? 'down' : 'up';
                                lastScrollTop = st;
                              }, { passive: true });

                              // 顶部与底部哨兵
                              const bottomSentinel = document.createElement('div');
                              bottomSentinel.style.height = '1px';
                              mainWrapEl.appendChild(bottomSentinel);
                              const topSentinel = document.createElement('div');
                              topSentinel.style.height = '1px';
                              mainWrapEl.insertBefore(topSentinel, mainWrapEl.firstChild);

                              // 覆盖 renderDay 以支持顶部插入
                              const _renderDay = renderDay;
                              renderDay = function(idx, position = 'end') {
                                if (idx < 0 || idx >= chunks.length || loaded.has(idx)) return;
                                const section = document.createElement('section');
                                section.setAttribute('data-day-index', String(idx));
                                section.innerHTML = chunks[idx].html;
                                if (position === 'start') {
                                  mainWrapEl.insertBefore(section, mainWrapEl.firstChild.nextSibling || mainWrapEl.firstChild);
                                } else {
                                  mainWrapEl.appendChild(section);
                                }
                                loaded.add(idx);
                                lastLoaded = Math.max(lastLoaded, idx);
                                if (firstLoaded > idx || loaded.size === 1) firstLoaded = idx;
                                // 确保 topSentinel 始终在首位
                                if (mainWrapEl.firstChild !== topSentinel) {
                                  mainWrapEl.insertBefore(topSentinel, mainWrapEl.firstChild);
                                }
                              };

                              // 根据滚动方向卸载顶部或底部
                              const _unload = unloadIfNeeded;
                              unloadIfNeeded = function() {
                                while (loaded.size > MAX_LOADED_DAYS) {
                                  if (scrollDir === 'down') {
                                    // 移除顶部最早一天
                                    const sec = mainWrapEl.querySelector(`section[data-day-index="${firstLoaded}"]`);
                                    if (sec) sec.remove();
                                    loaded.delete(firstLoaded);
                                    let next = firstLoaded + 1;
                                    while (next < chunks.length && !loaded.has(next)) next++;
                                    firstLoaded = next;
                                  } else {
                                    // 移除底部最新一天
                                    const maxIdx = Math.max(...loaded);
                                    const sec = mainWrapEl.querySelector(`section[data-day-index="${maxIdx}"]`);
                                    if (sec) sec.remove();
                                    loaded.delete(maxIdx);
                                    lastLoaded = loaded.size ? Math.max(...loaded) : -1;
                                  }
                                }
                              };

                              const bottomIO = new IntersectionObserver(entries => {
                                entries.forEach(entry => {
                                  if (entry.isIntersecting) {
                                    const next = lastLoaded + 1;
                                    if (next < chunks.length) {
                                      renderDay(next, 'end');
                                      unloadIfNeeded();
                                    }
                                  }
                                });
                              }, { root: previewContent, rootMargin: '300px' });
                              bottomIO.observe(bottomSentinel);

                              const topIO = new IntersectionObserver(entries => {
                                entries.forEach(entry => {
                                  if (entry.isIntersecting) {
                                    const prev = firstLoaded - 1;
                                    if (prev >= 0) {
                                      const prevHeight = mainWrapEl.scrollHeight;
                                      renderDay(prev, 'start');
                                      const newHeight = mainWrapEl.scrollHeight;
                                      // 维持视觉位置不跳变
                                      previewContent.scrollTop += (newHeight - prevHeight);
                                      unloadIfNeeded();
                                    }
                                  }
                                });
                              }, { root: previewContent, rootMargin: '300px' });
                              topIO.observe(topSentinel);

                              // 替换侧边索引为按天跳转并按需加载
                              const side = previewContent.querySelector('#sideNav');
                              if (side) {
                                side.innerHTML = '<h3>日期索引</h3>' + chunks.map(function(c,i){ return '<a href="#" data-idx="' + i + '">' + c.date + '</a>'; }).join('');
                                side.addEventListener('click', (e)=>{
                                  const a = e.target.closest('a');
                                  if (!a) return;
                                  e.preventDefault();
                                  const idx = Number(a.getAttribute('data-idx'));
                                  if (!loaded.has(idx)) renderDay(idx);
                                  unloadIfNeeded();
                                  const sec = mainWrapEl.querySelector('section[data-day-index="' + idx + '"]');
                                  if (sec) sec.scrollIntoView({ behavior:'smooth', block:'start' });
                                });
                              }

                              // 头部搜索：跨天定位并高亮
                              const inputEl = document.getElementById('previewSearchInput');
                              const btnEl = document.getElementById('previewSearchBtn');
                              const prevEl = document.getElementById('previewPrevBtn');
                              const nextEl = document.getElementById('previewNextBtn');
                              const countEl = document.getElementById('previewSearchCount');
                              let matchedIdxs = [];
                              let currentMatchPtr = -1;

                              function highlightInChunk(idx, q){
                                const sec = mainWrapEl.querySelector('section[data-day-index="' + idx + '"]');
                                if (!sec) return null;
                                sec.querySelectorAll('.match').forEach(el=>el.classList.remove('match'));
                                if (!q) return null;
                                const msgs = Array.from(sec.querySelectorAll('.msg'));
                                const ql = q.toLowerCase();
                                let firstFound = null;
                                msgs.forEach(m=>{
                                  const txt = (m.textContent||'').toLowerCase();
                                  if (txt.includes(ql)) { m.classList.add('match'); if (!firstFound) firstFound = m; }
                                });
                                return firstFound;
                              }
                              function doSearch(goNext=true){
                                const q = (inputEl && 'value' in inputEl ? inputEl.value : '').trim();
                                if (!q){ matchedIdxs=[]; currentMatchPtr=-1; if (countEl) countEl.textContent='0/0'; return; }
                                matchedIdxs = chunks.map((c,i)=>c.text.includes(q.toLowerCase())?i:-1).filter(i=>i!==-1);
                                if (!matchedIdxs.length){ if (countEl) countEl.textContent='0/0'; return; }
                                currentMatchPtr = (currentMatchPtr + (goNext?1:-1) + matchedIdxs.length) % matchedIdxs.length;
                                const dayIdx = matchedIdxs[currentMatchPtr];
                                if (!loaded.has(dayIdx)) renderDay(dayIdx);
                                unloadIfNeeded();
                                const firstMsg = highlightInChunk(dayIdx, q);
                                if (countEl) countEl.textContent = `${currentMatchPtr+1}/${matchedIdxs.length}`;
                                const sec = mainWrapEl.querySelector('section[data-day-index="' + dayIdx + '"]');
                                if (firstMsg) firstMsg.scrollIntoView({ behavior:'smooth', block:'center' });
                                else if (sec) sec.scrollIntoView({ behavior:'smooth', block:'start' });
                              }
                              btnEl && btnEl.addEventListener('click', ()=>doSearch(true));
                              nextEl && nextEl.addEventListener('click', ()=>doSearch(true));
                              prevEl && prevEl.addEventListener('click', ()=>doSearch(false));
                              inputEl && inputEl.addEventListener('keydown', (e)=>{ if (e.key==='Enter') doSearch(true); });

                              mainWrapEl.__paginated = true;
                              if (typeof statusDiv !== 'undefined' && statusDiv) statusDiv.textContent = '预览已生成（按天分页，支持搜索）';
                            })();
                            
                        } catch (e) {
                            console.warn('预览脚本执行失败:', e);
                        }
                    }, 200);
                }
                
                statusDiv.textContent = '预览已生成';
            } else {
                statusDiv.textContent = '预览容器未找到';
            }
        }
    },

    applyAutoDelayState: function(enabled) {
        const messageDelayInput = document.getElementById('messageDelay');
        if (!messageDelayInput) return;

        if (enabled) {
            messageDelayInput.disabled = true;
            messageDelayInput.readOnly = true;
            messageDelayInput.classList.add('disabled-input');
            // 可以在这里立即触发一次计算
            if (window.ChatFunctions && typeof window.ChatFunctions.updateAutoCalculatedDelay === 'function') {
                window.ChatFunctions.updateAutoCalculatedDelay();
            }
        } else {
            messageDelayInput.disabled = false;
            messageDelayInput.readOnly = false;
            messageDelayInput.classList.remove('disabled-input');
        }
    },

    saveAutoDelayConfig: async function() {
        if (!this.IDBHelper) return;
        try {
            await this.IDBHelper.save('settings', {
                id: 'autoDelayConfig',
                config: WA_JS_Panel.autoDelayConfig
            });
        } catch (error) {
            console.error('Failed to save auto delay config:', error);
        }
    },

    loadAutoDelayConfig: async function() {
        if (!this.IDBHelper) return { enabled: true }; // 默认开启
        try {
            const data = await this.IDBHelper.get('settings', 'autoDelayConfig');
            // 如果未设置，则默认为开启
            return data ? data.config : { enabled: true };
        } catch (error) {
            console.error('Failed to load auto delay config:', error);
            return { enabled: true }; // 出错时也默认开启
        }
    },
};

// 尝试将GeneralFunctions添加到window对象
window.GeneralFunctions = GeneralFunctions;