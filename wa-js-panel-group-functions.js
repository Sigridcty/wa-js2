const GroupFunctions = {
    config: {
        groupLinksInputId: 'groupLinksInput',
        createGroupModalId: 'createGroupModal',
        groupNameInputId: 'groupNameInput',
        participantsInputId: 'participantsInput',
        batchCreateCheckboxId: 'batchCreateCheckbox',
        batchOptionsId: 'batchOptions',
        groupCountInputId: 'groupCountInput',
        recursiveNamingCheckboxId: 'recursiveNamingCheckbox',
        confirmCreateGroupId: 'confirmCreateGroup',
        creationIntervalId: 'creationIntervalInput',
        defaultCreationInterval: 1000, // 默认间隔时间，1秒
        groupPreviewContainerId: 'groupPreviewContainer',
        joinAllGroupsId: 'joinAllGroups',
        refreshGroupInfoId: 'refreshGroupInfo',
        directJoinBtnId: 'directJoinLinks',
        joinProgressContainerId: 'joinProgressContainer',
        joinProgressBarId: 'joinProgressBar',
        joinProgressTextId: 'joinProgressText',
        joinResultContainerId: 'joinResultContainer',
        joinResultTextId: 'joinResultText',
        joinResultListId: 'joinResultList',
        copyJoinSuccessId: 'copyJoinSuccess',
        copyJoinFailedId: 'copyJoinFailed'
    },
    // 存储群组信息和状态
    groupsData: new Map(),
    
    init: async function() {
        console.log('Initializing GroupFunctions...');
        
        // 获取IDBHelper引用，如果需要的话
        this.IDBHelper = window.IDBHelper || null;
        
        try {
            const htmlContent = `
                <div id="groupFunctions">
                    <h4>群组功能</h4>
                    
                    <!-- 快速操作区 -->
                    <div class="quick-actions">
                        <button id="createGroup" class="quick-btn primary">创建群组</button>
                        <button id="manualJoinGroup" class="quick-btn secondary">手动加入</button>
                    </div>
                    
                    <!-- 批量进群区 -->
                    <div class="batch-join-section">
                        <div class="section-header">
                            <span class="section-icon">📋</span>
                            <span class="section-title">批量进群</span>
                        </div>
                        <div class="input-wrapper">
                            <textarea id="${this.config.groupLinksInputId}" placeholder="粘贴群组链接或邀请码；粘贴后可直接点击『直接加入』。支持格式：&#10;群组名称: https://chat.whatsapp.com/xxx&#10;https://chat.whatsapp.com/xxx&#10;或直接粘贴邀请码"></textarea>
                            <div class="input-actions">
                                <button id="${this.config.directJoinBtnId}" class="compact-btn primary">直接加入</button>
                                <button id="parseGroupLinks" class="compact-btn secondary">解析</button>
                                <button id="clearLinks" class="compact-btn secondary">清空</button>
                            </div>
                            <div id="${this.config.joinProgressContainerId}" class="join-progress" style="display: none;">
                                <div class="join-progress-bar" id="${this.config.joinProgressBarId}"></div>
                                <div class="join-progress-text" id="${this.config.joinProgressTextId}">准备中...</div>
                            </div>
                            <div id="${this.config.joinResultContainerId}" class="join-result" style="display: none;">
                                <div class="join-result-summary" id="${this.config.joinResultTextId}"></div>
                                <details class="join-result-details">
                                    <summary>查看详情</summary>
                                    <ul id="${this.config.joinResultListId}"></ul>
                                </details>
                                <div class="join-result-actions">
                                    <button id="${this.config.copyJoinSuccessId}" class="compact-btn secondary">复制成功</button>
                                    <button id="${this.config.copyJoinFailedId}" class="compact-btn secondary">复制失败</button>
                                </div>
                            </div>
                        </div>
                    </div>
                    
                    <!-- 群组预览区 -->
                    <div id="${this.config.groupPreviewContainerId}" class="group-preview-container" style="display: none;">
                        <div class="preview-header">
                            <div class="header-info">
                                <span class="preview-icon">👀</span>
                                <span class="preview-title">群组预览</span>
                                <span id="groupCount" class="count-badge">0</span>
                            </div>
                            <div class="header-actions">
                                <button id="${this.config.refreshGroupInfoId}" class="mini-btn">🔄</button>
                                <button id="${this.config.joinAllGroupsId}" class="mini-btn primary">全部加入</button>
                            </div>
                        </div>
                        <div id="groupsList" class="groups-list"></div>
                    </div>
                    
                    <!-- 手动加入群组模态框 -->
                    <div id="manualJoinModal" class="modal">
                        <div class="modal-content compact">
                            <div class="modal-header">
                                <h3>手动加入群组</h3>
                                <span class="close" data-modal="manualJoinModal">&times;</span>
                            </div>
                            <div class="modal-body">
                                <div class="input-group">
                                    <label>群组链接或邀请码</label>
                                    <input type="text" id="manualGroupInput" placeholder="https://chat.whatsapp.com/xxx 或直接输入邀请码">
                                </div>
                                <div class="modal-actions">
                                    <button id="confirmManualJoin" class="compact-btn primary">加入群组</button>
                                    <button class="compact-btn secondary" data-close="manualJoinModal">取消</button>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
                
                <!-- 创建群组模态框 -->
                <div id="${this.config.createGroupModalId}" class="modal">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h3>创建群组</h3>
                            <span class="close">&times;</span>
                        </div>
                        <div class="modal-body">
                            <div class="input-group">
                                <label>群组名称</label>
                                <input type="text" id="${this.config.groupNameInputId}" placeholder="输入群组名称">
                            </div>
                            <div class="input-group">
                                <label>参与者</label>
                                <textarea id="${this.config.participantsInputId}" placeholder="输入参与者手机号码，每行一个或用逗号分隔"></textarea>
                            </div>
                            <div class="checkbox-group">
                                <label class="checkbox-label">
                                    <input type="checkbox" id="${this.config.batchCreateCheckboxId}">
                                    <span class="checkmark"></span>
                                    批量创建
                                </label>
                            </div>
                            <div id="${this.config.batchOptionsId}" class="batch-options" style="display: none;">
                                <div class="input-group small">
                                    <label>创建数量</label>
                                    <input type="number" id="${this.config.groupCountInputId}" placeholder="数量" min="1" max="10">
                                </div>
                                <div class="checkbox-group">
                                    <label class="checkbox-label">
                                        <input type="checkbox" id="${this.config.recursiveNamingCheckboxId}">
                                        <span class="checkmark"></span>
                                        递增群名
                                    </label>
                                </div>
                                <div class="input-group small">
                                    <label>创建间隔(毫秒)</label>
                                    <input type="number" id="${this.config.creationIntervalId}" value="${this.config.defaultCreationInterval}" min="500" max="5000">
                                </div>
                            </div>
                            <div class="modal-actions">
                                <button id="${this.config.confirmCreateGroupId}" class="compact-btn primary">确认创建</button>
                                <button class="compact-btn secondary" data-close="${this.config.createGroupModalId}">取消</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
            
            if (window.WA_JS_Panel && typeof window.WA_JS_Panel.addFunctionToPanel === 'function') {
                WA_JS_Panel.addFunctionToPanel('group', htmlContent);
                this.addStyles();
                this.bindEvents();
                console.log('GroupFunctions initialization complete');
                return true;
            } else {
                console.log('WA_JS_Panel not available, initialization incomplete');
                return false;
            }
        } catch (error) {
            console.error('GroupFunctions initialization failed:', error);
            return false;
        }
    },
    addStyles: function() {
        const styleId = 'groupFunctions-styles';
        if (document.getElementById(styleId)) return;

        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
            #groupFunctions {
                max-width: 720px;
                margin: 15px auto 10px auto;
                padding: 16px 20px 20px 20px;
                background: linear-gradient(135deg, var(--wa-panel-background) 0%, var(--wa-panel-background-deep) 100%);
                border-radius: 12px;
                box-shadow: 0 4px 16px rgba(0,0,0,0.08);
                color: var(--wa-panel-text-primary);
                border: 1px solid var(--wa-panel-border-color);
            }

            #groupFunctions h4 {
                color: var(--wa-panel-accent-color);
                border-bottom: 1px solid var(--wa-panel-border-color);
                padding-bottom: 8px;
                margin: 0 0 16px 0;
                font-size: 1.1rem;
                font-weight: 600;
                display: flex;
                align-items: center;
                gap: 8px;
            }

            #groupFunctions h4::before {
                content: "👥";
                font-size: 1em;
            }

            /* 快速操作区 */
            .quick-actions {
                display: flex;
                gap: 8px;
                margin-bottom: 16px;
            }

            .quick-btn {
                padding: 6px 12px;
                border: none;
                border-radius: 8px;
                font-size: 11px;
                font-weight: 500;
                cursor: pointer;
                transition: all 0.2s;
                flex: 1;
            }

            .quick-btn.primary {
                background: var(--wa-panel-accent-color);
                color: white;
            }

            .quick-btn.secondary {
                background: var(--wa-panel-border-color);
                color: var(--wa-panel-text-primary);
            }

            .quick-btn:hover {
                transform: translateY(-1px);
                opacity: 0.9;
            }

            /* 批量进群区 */
            .batch-join-section {
                margin-bottom: 16px;
            }

            .section-header {
                display: flex;
                align-items: center;
                gap: 6px;
                margin-bottom: 8px;
            }

            .section-icon {
                font-size: 12px;
            }

            .section-title {
                font-size: 12px;
                font-weight: 600;
                color: var(--wa-panel-text-secondary);
            }

            .input-wrapper {
                position: relative;
            }

            #${this.config.groupLinksInputId} {
                width: 100%;
                min-height: 80px;
                max-width: 100%;
                box-sizing: border-box;
                padding: 10px 12px;
                border: 1px solid var(--wa-panel-border-color);
                border-radius: 8px;
                background: var(--wa-panel-input-background);
                color: var(--wa-panel-input-text);
                font-size: 11px;
                resize: vertical;
                margin-bottom: 8px;
                transition: all 0.2s;
            }

            #${this.config.groupLinksInputId}:focus {
                border-color: var(--wa-panel-accent-color);
                outline: none;
                box-shadow: 0 0 0 2px rgba(37, 211, 102, 0.1);
            }

            #${this.config.groupLinksInputId}::placeholder {
                color: var(--wa-panel-text-secondary);
                font-size: 10px;
            }

            .input-actions {
                display: flex;
                justify-content: flex-end;
                gap: 6px;
            }

            .compact-btn {
                padding: 4px 8px;
                border: none;
                border-radius: 6px;
                font-size: 10px;
                font-weight: 500;
                cursor: pointer;
                transition: all 0.2s;
            }

            .compact-btn.primary {
                background: var(--wa-panel-accent-color);
                color: white;
            }

            .compact-btn.secondary {
                background: var(--wa-panel-border-color);
                color: var(--wa-panel-text-primary);
            }

            .compact-btn:hover {
                opacity: 0.9;
            }

            .group-preview-container {
                border: 1px solid var(--wa-panel-border-color);
                border-radius: 8px;
                background: var(--wa-panel-background-deep);
                padding: 12px;
                margin-top: 16px;
            }

            .preview-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 12px;
                padding-bottom: 8px;
                border-bottom: 1px solid var(--wa-panel-border-color);
            }

            .header-info {
                display: flex;
                align-items: center;
                gap: 6px;
            }

            .preview-icon {
                font-size: 12px;
            }

            .preview-title {
                font-size: 12px;
                font-weight: 600;
                color: var(--wa-panel-text-primary);
            }

            .count-badge {
                background: var(--wa-panel-accent-color);
                color: white;
                font-size: 9px;
                font-weight: 600;
                padding: 2px 6px;
                border-radius: 10px;
                min-width: 14px;
                text-align: center;
            }

            .header-actions {
                display: flex;
                gap: 6px;
            }

            .mini-btn {
                padding: 4px 8px;
                border: none;
                border-radius: 6px;
                font-size: 10px;
                font-weight: 500;
                cursor: pointer;
                transition: all 0.2s;
                background: var(--wa-panel-border-color);
                color: var(--wa-panel-text-primary);
            }

            .mini-btn.primary {
                background: var(--wa-panel-accent-color);
                color: white;
            }

            .mini-btn:hover {
                opacity: 0.9;
            }

            .action-btn {
                padding: 10px 20px;
                border-radius: 12px;
                border: none;
                cursor: pointer;
                font-size: 13px;
                font-weight: 600;
                transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                background: var(--wa-panel-border-color);
                color: var(--wa-panel-text-primary);
                position: relative;
                overflow: hidden;
                box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            }

            .action-btn::before {
                content: '';
                position: absolute;
                top: 0;
                left: -100%;
                width: 100%;
                height: 100%;
                background: linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent);
                transition: left 0.5s;
            }

            .action-btn:hover::before {
                left: 100%;
            }

            .action-btn.primary {
                background: linear-gradient(135deg, var(--wa-panel-accent-color), #45c662);
                color: white;
                box-shadow: 0 4px 15px rgba(37, 211, 102, 0.3);
            }

            .action-btn:hover {
                transform: translateY(-2px);
                box-shadow: 0 6px 20px rgba(0,0,0,0.15);
            }

            .action-btn.primary:hover {
                box-shadow: 0 6px 25px rgba(37, 211, 102, 0.4);
            }

            .groups-list {
                max-height: 300px;
                overflow-y: auto;
            }

            .groups-list::-webkit-scrollbar {
                width: 4px;
            }

            .groups-list::-webkit-scrollbar-track {
                background: var(--wa-panel-background-deep);
            }

            .groups-list::-webkit-scrollbar-thumb {
                background: var(--wa-panel-accent-color);
                border-radius: 2px;
            }

            .group-preview-item {
                border: 1px solid var(--wa-panel-border-color);
                border-radius: 6px;
                margin-bottom: 8px;
                background: var(--wa-panel-background);
                overflow: hidden;
                transition: all 0.2s;
            }

            .group-preview-item:hover {
                border-color: var(--wa-panel-accent-color);
                box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            }

            .group-preview-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 8px 10px;
                background: var(--wa-panel-background-deep);
                border-bottom: 1px solid var(--wa-panel-border-color);
            }

            .group-preview-title {
                display: flex;
                align-items: center;
                gap: 6px;
                flex: 1;
            }

            .group-name {
                font-weight: 500;
                color: var(--wa-panel-text-primary);
                margin: 0;
                font-size: 11px;
                display: flex;
                align-items: center;
                gap: 4px;
                max-width: 120px;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            }

            .group-name::before {
                content: "👥";
                font-size: 10px;
            }

            .group-status {
                padding: 5px 6px;
                border-radius: 8px;
                font-size: 9px;
                font-weight: 500;
                text-transform: uppercase;
                letter-spacing: 0.3px;
            }

            .group-status.joined {
                background: #4caf50;
                color: white;
            }

            .group-status.joined::before {
                content: "✅ ";
            }

            .group-status.not-joined {
                background: #ff9800;
                color: white;
            }

            .group-status.not-joined::before {
                content: "⏳ ";
            }

            .group-status.error {
                background: #f44336;
                color: white;
            }

            .group-status.error::before {
                content: "❌ ";
            }

            .group-status.loading {
                background: #2196f3;
                color: white;
            }

            .group-status.loading::before {
                content: "🔄 ";
                animation: spin 1s linear infinite;
            }

            .group-actions {
                display: flex;
                gap: 4px;
            }

            .group-action-btn {
                padding: 3px 6px;
                border-radius: 4px;
                border: none;
                cursor: pointer;
                font-size: 9px;
                font-weight: 500;
                transition: all 0.2s;
            }

            .group-action-btn.join {
                background: var(--wa-panel-accent-color);
                color: white;
            }

            .group-action-btn.joined {
                background: #4caf50;
                color: white;
                cursor: default;
            }

            .group-action-btn.refresh {
                background: #607d8b;
                color: white;
            }

            .group-action-btn:hover:not(.joined) {
                opacity: 0.8;
            }

            .group-preview-details {
                padding: 8px;
                display: none;
                background: var(--wa-panel-background);
                font-size: 10px;
            }

            .group-preview-details.expanded {
                display: block;
            }

            .group-detail-row {
                display: flex;
                margin-bottom: 4px;
                font-size: 10px;
                align-items: flex-start;
                padding: 2px 4px;
                border-radius: 4px;
            }

            .group-detail-row:hover {
                background-color: rgba(255,255,255,0.03);
            }

            .group-detail-label {
                font-weight: 500;
                color: var(--wa-panel-text-secondary);
                width: 60px;
                flex-shrink: 0;
                font-size: 9px;
            }

            .group-detail-value {
                color: var(--wa-panel-text-primary);
                flex: 1;
                word-break: break-word;
                user-select: text;
                cursor: text;
                padding: 2px 4px;
                border-radius: 2px;
                background: var(--wa-panel-background-deep);
                font-size: 9px;
                font-family: monospace;
            }

            .group-detail-value:hover {
                background: var(--wa-panel-border-color);
            }

            .group-description {
                background: var(--wa-panel-background-deep);
                padding: 6px;
                border-radius: 4px;
                margin: 4px 0;
                font-size: 9px;
                line-height: 1.3;
                color: var(--wa-panel-text-primary);
                max-height: 80px;
                overflow-y: auto;
                white-space: pre-wrap;
                user-select: text;
                cursor: text;
                border: 1px solid transparent;
                position: relative;
            }

            .group-description:hover {
                border-color: var(--wa-panel-accent-color);
            }

            .group-description::-webkit-scrollbar {
                width: 6px;
            }

            .group-description::-webkit-scrollbar-track {
                background: rgba(0,0,0,0.1);
                border-radius: 3px;
            }

            .group-description::-webkit-scrollbar-thumb {
                background: var(--wa-panel-accent-color);
                border-radius: 3px;
                opacity: 0.7;
            }

            .group-description::-webkit-scrollbar-thumb:hover {
                background: var(--wa-panel-accent-color);
                opacity: 1;
            }

            /* 滚动提示样式 */
            .group-description::after {
                content: '';
                position: absolute;
                bottom: 0;
                left: 0;
                right: 0;
                height: 8px;
                background: linear-gradient(transparent, var(--wa-panel-background-deep));
                pointer-events: none;
                opacity: 0;
                transition: opacity 0.2s;
            }

            .group-description[data-scrollable="true"]::after {
                opacity: 1;
            }

            .expand-toggle {
                background: var(--wa-panel-accent-color);
                border: none;
                color: white;
                cursor: pointer;
                font-size: 8px;
                font-weight: 500;
                padding: 1px 4px;
                border-radius: 4px;
                transition: opacity 0.2s;
                margin-top: 2px;
                height: 24px;
                line-height: 1;
            }

            .expand-toggle:hover {
                opacity: 0.8;
            }

            /* 模态框样式 */
            .modal {
                display: none;
                position: fixed;
                z-index: 1000;
                left: 0;
                top: 0;
                width: 100%;
                height: 100%;
                background-color: rgba(0,0,0,0.5);
            }

            .modal-content {
                background-color: var(--wa-panel-background);
                margin: 15% auto;
                padding: 0;
                border: 1px solid var(--wa-panel-border-color);
                border-radius: 8px;
                width: 90%;
                max-width: 400px;
                box-shadow: 0 4px 16px rgba(0,0,0,0.2);
            }

            .modal-content.compact {
                max-width: 350px;
            }

            .modal-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 12px 16px;
                border-bottom: 1px solid var(--wa-panel-border-color);
                background: var(--wa-panel-background-deep);
            }

            .modal-header h3 {
                margin: 0;
                font-size: 14px;
                font-weight: 600;
                color: var(--wa-panel-text-primary);
            }

            .modal-body {
                padding: 16px;
            }

            .input-group {
                margin-bottom: 12px;
            }

            .input-group.small {
                margin-bottom: 8px;
            }

            .input-group label {
                display: block;
                margin-bottom: 4px;
                font-size: 11px;
                font-weight: 500;
                color: var(--wa-panel-text-secondary);
            }

            .input-group input,
            .input-group textarea {
                width: 100%;
                padding: 6px 8px;
                border: 1px solid var(--wa-panel-border-color);
                border-radius: 4px;
                background: var(--wa-panel-input-background);
                color: var(--wa-panel-input-text);
                font-size: 11px;
                box-sizing: border-box;
            }

            .input-group textarea {
                min-height: 60px;
                resize: vertical;
            }

            .checkbox-group {
                margin-bottom: 12px;
            }

            .checkbox-label {
                display: flex;
                align-items: center;
                gap: 6px;
                font-size: 11px;
                color: var(--wa-panel-text-primary);
                cursor: pointer;
            }

            .checkmark {
                width: 12px;
                height: 12px;
                border: 1px solid var(--wa-panel-border-color);
                border-radius: 2px;
                position: relative;
            }

            .checkbox-label input[type="checkbox"] {
                display: none;
            }

            .checkbox-label input[type="checkbox"]:checked + .checkmark {
                background: var(--wa-panel-accent-color);
                border-color: var(--wa-panel-accent-color);
            }

            .checkbox-label input[type="checkbox"]:checked + .checkmark::after {
                content: "✓";
                position: absolute;
                left: 50%;
                top: 50%;
                transform: translate(-50%, -50%);
                color: white;
                font-size: 8px;
                font-weight: bold;
            }

            .batch-options {
                background: var(--wa-panel-background-deep);
                padding: 8px;
                border-radius: 4px;
                margin-top: 8px;
            }

            .modal-actions {
                display: flex;
                gap: 8px;
                justify-content: flex-end;
                margin-top: 16px;
            }

            .close {
                color: var(--wa-panel-text-secondary);
                font-size: 18px;
                font-weight: bold;
                cursor: pointer;
                transition: color 0.2s;
            }

            .close:hover {
                color: var(--wa-panel-text-primary);
            }

            #groupFunctions button {
                background: linear-gradient(135deg, var(--wa-panel-accent-color), #45c662);
                color: white;
                border: none;
                padding: 8px 12px;
                margin: 0;
                border-radius: 12px;
                cursor: pointer;
                font-size: 12px;
                font-weight: 600;
                transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
                box-shadow: 0 4px 15px rgba(37, 211, 102, 0.3);
                position: relative;
                overflow: hidden;
                backdrop-filter: blur(10px);
            }

            #groupFunctions button::before {
                content: '';
                position: absolute;
                top: 0;
                left: -100%;
                width: 100%;
                height: 100%;
                background: linear-gradient(90deg, transparent, rgba(255,255,255,0.2), transparent);
                transition: left 0.5s;
            }

            #groupFunctions button:hover::before {
                left: 100%;
            }

            #groupFunctions button:hover {
                transform: translateY(-2px);
                box-shadow: 0 6px 25px rgba(37, 211, 102, 0.4);
            }

            #groupFunctions button:active {
                transform: scale(0.95);
            }

            #groupFunctions button:disabled {
                background: linear-gradient(135deg, var(--wa-panel-border-color), #888);
                cursor: not-allowed;
                opacity: 0.6;
                transform: none;
                box-shadow: none;
            }

            .loading-spinner {
                display: inline-block;
                width: 14px;
                height: 14px;
                border: 2px solid rgba(255,255,255,0.3);
                border-radius: 50%;
                border-top-color: white;
                animation: spin 1s linear infinite;
                margin-right: 8px;
            }

            @keyframes spin {
                to { transform: rotate(360deg); }
            }

            /* 复制提示 */
            .copy-hint {
                position: absolute;
                top: -30px;
                left: 50%;
                transform: translateX(-50%);
                background: var(--wa-panel-accent-color);
                color: white;
                padding: 4px 8px;
                border-radius: 6px;
                font-size: 11px;
                opacity: 0;
                pointer-events: none;
                transition: all 0.3s;
                z-index: 1000;
            }

            .copy-hint::after {
                content: '';
                position: absolute;
                top: 100%;
                left: 50%;
                transform: translateX(-50%);
                border: 4px solid transparent;
                border-top-color: var(--wa-panel-accent-color);
            }

            .group-detail-value:hover .copy-hint {
                opacity: 1;
            }

            /* 选中文本样式 */
            .group-detail-value::selection,
            .group-description::selection {
                background: rgba(37, 211, 102, 0.3);
                color: var(--wa-panel-text-primary);
            }
            
            /* 直接加入进度条 */
            .join-progress {
                position: relative;
                width: 100%;
                background: var(--wa-panel-background-deep);
                border: 1px solid var(--wa-panel-border-color);
                border-radius: 8px;
                height: 28px;
                margin-top: 8px;
                overflow: hidden;
            }
            .join-progress-bar {
                position: absolute;
                top: 0;
                left: 0;
                height: 100%;
                width: 0%;
                background: linear-gradient(135deg, var(--wa-panel-accent-color), #45c662);
                transition: width 0.25s ease;
            }
            .join-progress-text {
                position: relative;
                z-index: 1;
                text-align: center;
                line-height: 28px;
                font-size: 10px;
                color: #fff;
                text-shadow: 0 1px 2px rgba(0,0,0,0.25);
            }

            /* 加群结果面板 */
            .join-result {
                margin-top: 8px;
                padding: 8px;
                border: 1px solid var(--wa-panel-border-color);
                border-radius: 8px;
                background: var(--wa-panel-background-deep);
            }
            .join-result-summary {
                font-size: 11px;
                margin-bottom: 6px;
                color: var(--wa-panel-text-primary);
            }
            .join-result-details summary {
                cursor: pointer;
                font-size: 11px;
                color: var(--wa-panel-text-secondary);
                margin-bottom: 6px;
            }
            .join-result-details ul {
                margin: 6px 0 0 16px;
                padding: 0;
                list-style: disc;
                max-height: 140px;
                overflow: auto;
            }
            .join-result-details li {
                font-size: 10px;
                color: var(--wa-panel-text-primary);
                margin-bottom: 2px;
                word-break: break-all;
            }
            .join-result-details li.success { color: #4caf50; }
            .join-result-details li.failed { color: #f44336; }
            .join-result-actions { margin-top: 6px; display: flex; gap: 6px; }
            
            // ... existing styles for other elements ...
        `;
        document.head.appendChild(style);
        
        // ... existing dark mode styles ...
    },

    bindEvents: function() {
        // 基本功能按钮
        document.getElementById('createGroup').addEventListener('click', this.showCreateGroupModal.bind(this));
        document.getElementById('manualJoinGroup').addEventListener('click', this.showManualJoinModal.bind(this));
        document.getElementById(this.config.confirmCreateGroupId).addEventListener('click', this.createGroup.bind(this));
        document.getElementById('confirmManualJoin').addEventListener('click', this.handleManualJoin.bind(this));
        
        // 批量操作按钮
        document.getElementById('parseGroupLinks').addEventListener('click', this.parseGroupLinks.bind(this));
        document.getElementById('clearLinks').addEventListener('click', this.clearLinks.bind(this));
        document.getElementById(this.config.directJoinBtnId).addEventListener('click', this.directJoinFromInput.bind(this));
        document.getElementById(this.config.joinAllGroupsId).addEventListener('click', this.joinAllGroups.bind(this));
        document.getElementById(this.config.refreshGroupInfoId).addEventListener('click', this.refreshAllGroupInfo.bind(this));
        document.getElementById(this.config.copyJoinSuccessId).addEventListener('click', () => this.copyJoinResults('success'));
        document.getElementById(this.config.copyJoinFailedId).addEventListener('click', () => this.copyJoinResults('failed'));
        
        // 批量创建选项
        document.getElementById(this.config.batchCreateCheckboxId).addEventListener('change', function() {
            document.getElementById(GroupFunctions.config.batchOptionsId).style.display = this.checked ? 'block' : 'none';
        });

        // 模态框关闭事件
        document.addEventListener('click', (e) => {
            // 关闭按钮
            if (e.target.classList.contains('close')) {
                const modalId = e.target.dataset.modal || e.target.closest('.modal').id;
                this.closeModal(modalId);
            }
            
            // 取消按钮
            if (e.target.hasAttribute('data-close')) {
                this.closeModal(e.target.getAttribute('data-close'));
            }
            
            // 点击模态框外部关闭
            if (e.target.classList.contains('modal')) {
                this.closeModal(e.target.id);
            }
        });

        // 群组预览事件委托
        document.addEventListener('click', async (e) => {
            // 展开/折叠详情
            if (e.target.classList.contains('expand-toggle')) {
                const details = e.target.closest('.group-preview-item').querySelector('.group-preview-details');
                details.classList.toggle('expanded');
                e.target.textContent = details.classList.contains('expanded') ? '收起' : '详情';
            }

            // 加入单个群组
            if (e.target.classList.contains('group-action-btn') && e.target.classList.contains('join')) {
                const inviteCode = e.target.dataset.inviteCode;
                await this.joinSingleGroup(inviteCode, e.target);
            }

            // 刷新单个群组信息
            if (e.target.classList.contains('group-action-btn') && e.target.classList.contains('refresh')) {
                const inviteCode = e.target.dataset.inviteCode;
                await this.refreshSingleGroupInfo(inviteCode);
            }
        });
    },

    // 新增：显示手动加入群组模态框
    showManualJoinModal: function() {
        document.getElementById('manualJoinModal').style.display = 'block';
        document.getElementById('manualGroupInput').value = '';
        document.getElementById('manualGroupInput').focus();
    },

    // 新增：处理手动加入群组
    handleManualJoin: async function() {
        const input = document.getElementById('manualGroupInput').value.trim();
        if (!input) {
            WA_JS_Panel.showToast('请输入群组链接或邀请码', 3000);
            return;
        }

        const confirmBtn = document.getElementById('confirmManualJoin');
        const originalText = confirmBtn.innerHTML;
        confirmBtn.innerHTML = '<span class="loading-spinner"></span>加入中...';
        confirmBtn.disabled = true;

        try {
            let inviteCode = input;
            
            // 如果是完整链接，提取邀请码
            if (input.includes('chat.whatsapp.com/')) {
                inviteCode = this.extractInviteCode(input);
                if (!inviteCode) {
                    throw new Error('无效的群组链接格式');
                }
            }

            await WPP.group.join(inviteCode);
            WA_JS_Panel.showToast('成功加入群组！', 3000);
            this.closeModal('manualJoinModal');

        } catch (error) {
            console.error('手动加入群组失败:', error);
            WA_JS_Panel.showToast('加入群组失败: ' + error.message, 5000);
        } finally {
            confirmBtn.innerHTML = originalText;
            confirmBtn.disabled = false;
        }
    },

    // 新增：无需解析直接从输入框批量加入
    directJoinFromInput: async function() {
        const text = document.getElementById(this.config.groupLinksInputId).value.trim();
        if (!text) {
            WA_JS_Panel.showToast('请先输入群组链接或邀请码', 3000);
            return;
        }

        const allCodes = this.extractInviteCodesList(text);
        if (allCodes.length === 0) {
            WA_JS_Panel.showToast('未发现有效的群组链接或邀请码', 3000);
            return;
        }

        const directBtn = document.getElementById(this.config.directJoinBtnId);
        const parseBtn = document.getElementById('parseGroupLinks');
        const clearBtn = document.getElementById('clearLinks');
        const originalText = directBtn.innerHTML;

        const progressContainer = document.getElementById(this.config.joinProgressContainerId);
        const progressBar = document.getElementById(this.config.joinProgressBarId);
        const progressText = document.getElementById(this.config.joinProgressTextId);

        directBtn.disabled = true;
        parseBtn.disabled = true;
        clearBtn.disabled = true;
        directBtn.innerHTML = '<span class="loading-spinner"></span>正在加入...';
        progressContainer.style.display = 'block';
        progressBar.style.width = '0%';
        progressText.textContent = `准备中...`;

        let successCount = 0;
        let failCount = 0;
        let skippedCount = 0;
        const successCodes = [];
        const failedItems = [];

        let toProcessCodes = allCodes;
        try {
            // 预先过滤已加入的群，减少失败提示
            const myGroups = await this.getMyGroups();
            toProcessCodes = allCodes.filter(code => !myGroups.some(g =>
                (g.id && typeof g.id === 'string' && g.id.includes(code)) ||
                (g.inviteCode && g.inviteCode === code)
            ));
            skippedCount = allCodes.length - toProcessCodes.length;
        } catch (e) {
            // 若获取我的群失败，不做过滤
            console.warn('获取已加入群失败，跳过预过滤');
        }

        const total = toProcessCodes.length;
        if (skippedCount > 0) {
            WA_JS_Panel.showToast(`检测到 ${skippedCount} 个已在群中，将自动跳过`, 3000);
        }

        for (let i = 0; i < toProcessCodes.length; i++) {
            const code = toProcessCodes[i];
            try {
                await WPP.group.join(code);
                successCount++;
                successCodes.push(code);
            } catch (err) {
                console.error(`加入失败 ${code}:`, err);
                failCount++;
                failedItems.push({ code, message: (err && err.message) ? err.message : '未知错误' });
            }

            const processed = i + 1;
            const percent = Math.round((processed / Math.max(total, 1)) * 100);
            progressBar.style.width = percent + '%';
            progressText.textContent = `已处理 ${processed}/${total} · 成功 ${successCount} · 失败 ${failCount}${skippedCount ? ` · 已在群 ${skippedCount}` : ''}`;

            if (i < toProcessCodes.length - 1) {
                await new Promise(r => setTimeout(r, 800));
            }
        }

        WA_JS_Panel.showToast(`加入完成！成功: ${successCount}，失败: ${failCount}${skippedCount ? `，已在群: ${skippedCount}` : ''}`, 6000);
        this.renderJoinResults({ success: successCodes, failed: failedItems, skipped: skippedCount });

        directBtn.innerHTML = originalText;
        directBtn.disabled = false;
        parseBtn.disabled = false;
        clearBtn.disabled = false;
    },

    // 新增：从文本中提取邀请码列表（支持 名称:链接 / 链接 / 纯邀请码）
    extractInviteCodesList: function(text) {
        const lines = text.split(/\n|,/).map(l => l.trim()).filter(Boolean);
        const codes = new Set();

        for (const line of lines) {
            // 名称: 链接
            const namedLinkMatch = line.match(/^(.+?):\s*(https:\/\/chat\.whatsapp\.com\/\S+)/);
            if (namedLinkMatch) {
                const url = namedLinkMatch[2];
                const code = this.extractInviteCode(url);
                if (code) codes.add(code);
                continue;
            }

            // 直接链接
            const linkMatch = line.match(/https:\/\/chat\.whatsapp\.com\/\S+/);
            if (linkMatch) {
                const code = this.extractInviteCode(linkMatch[0]);
                if (code) codes.add(code);
                continue;
            }

            // 纯邀请码（宽松匹配）
            if (/^[A-Za-z0-9-_]{10,}$/.test(line)) {
                codes.add(line);
                continue;
            }
        }

        return Array.from(codes);
    },

    // 新增：渲染加群结果面板
    renderJoinResults: function(result) {
        const container = document.getElementById(this.config.joinResultContainerId);
        const summaryEl = document.getElementById(this.config.joinResultTextId);
        const listEl = document.getElementById(this.config.joinResultListId);
        if (!container || !summaryEl || !listEl) return;

        const successCount = (result.success && result.success.length) || 0;
        const failCount = (result.failed && result.failed.length) || 0;
        const skippedCount = result.skipped || 0;

        summaryEl.textContent = `结果：成功 ${successCount} · 失败 ${failCount}${skippedCount ? ` · 已在群 ${skippedCount}` : ''}`;
        listEl.innerHTML = '';

        (result.success || []).forEach(code => {
            const li = document.createElement('li');
            li.className = 'success';
            li.textContent = `成功：${code}`;
            listEl.appendChild(li);
        });
        (result.failed || []).forEach(item => {
            const li = document.createElement('li');
            li.className = 'failed';
            li.textContent = `失败：${item.code}（${item.message}）`;
            listEl.appendChild(li);
        });

        container.style.display = 'block';
        // 缓存本次结果，供复制
        this._lastJoinResult = result;
    },

    // 新增：复制加群结果
    copyJoinResults: function(type) {
        const data = this._lastJoinResult || {};
        let text = '';
        if (type === 'success') {
            text = (data.success || []).join('\n');
        } else if (type === 'failed') {
            text = (data.failed || []).map(i => `${i.code}\t${i.message || ''}`).join('\n');
        }
        if (!text) {
            WA_JS_Panel.showToast('无可复制内容', 2000);
            return;
        }
        try {
            navigator.clipboard.writeText(text);
            WA_JS_Panel.showToast('已复制到剪贴板', 2000);
        } catch (e) {
            console.warn('复制失败，输出到控制台');
            console.log(text);
            WA_JS_Panel.showToast('复制失败，已输出到控制台', 3000);
        }
    },

    // 新增：通用模态框关闭方法
    closeModal: function(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.style.display = 'none';
        }
    },

    // 更新群组计数
    updateGroupCount: function() {
        const countBadge = document.getElementById('groupCount');
        if (countBadge) {
            countBadge.textContent = this.groupsData.size;
        }
    },

    // 新增：解析群组链接并获取信息
    parseGroupLinks: async function() {
        const groupLinksText = document.getElementById(this.config.groupLinksInputId).value.trim();
        if (!groupLinksText) {
            WA_JS_Panel.showToast('请先输入群组链接', 3000);
            return;
        }

        const parseBtn = document.getElementById('parseGroupLinks');
        parseBtn.innerHTML = '<span class="loading-spinner"></span>解析中...';
        parseBtn.disabled = true;

        try {
            const groupLinks = this.extractGroupLinksWithNames(groupLinksText);
            if (groupLinks.length === 0) {
                WA_JS_Panel.showToast('未发现有效的群组链接', 3000);
                return;
            }

            WA_JS_Panel.showToast(`发现 ${groupLinks.length} 个群组链接，正在获取信息...`, 3000);

            // 清空之前的数据
            this.groupsData.clear();

            // 显示预览容器
            const previewContainer = document.getElementById(this.config.groupPreviewContainerId);
            previewContainer.style.display = 'block';

            // 获取群组信息
            await this.fetchGroupsInfo(groupLinks);

            // 渲染群组列表
            this.renderGroupsList();
            
            // 更新群组计数
            this.updateGroupCount();

        } catch (error) {
            console.error('解析群组链接失败:', error);
            WA_JS_Panel.showToast('解析群组链接失败: ' + error.message, 5000);
        } finally {
            parseBtn.innerHTML = '解析';
            parseBtn.disabled = false;
        }
    },

    // 新增：提取群组链接和名称
    extractGroupLinksWithNames: function(text) {
        const lines = text.split('\n').filter(line => line.trim());
        const groupLinks = [];

        for (const line of lines) {
            const trimmedLine = line.trim();
            
            // 匹配 "名称: 链接" 格式
            const namedLinkMatch = trimmedLine.match(/^(.+?):\s*(https:\/\/chat\.whatsapp\.com\/\S+)/);
            if (namedLinkMatch) {
                const [, name, url] = namedLinkMatch;
                const code = this.extractInviteCode(url);
                if (code) {
                    groupLinks.push({ name: name.trim(), url, code });
                }
                continue;
            }

            // 匹配直接的链接
            const directLinkMatch = trimmedLine.match(/(https:\/\/chat\.whatsapp\.com\/\S+)/);
            if (directLinkMatch) {
                const url = directLinkMatch[1];
                const code = this.extractInviteCode(url);
                if (code) {
                    groupLinks.push({ name: null, url, code });
                }
            }
        }

        return groupLinks;
    },

    // 新增：获取所有群组信息
    fetchGroupsInfo: async function(groupLinks) {
        const myGroups = await this.getMyGroups();
        
        for (const linkData of groupLinks) {
            const { name, url, code } = linkData;
            
            try {
                // 检查是否已加入
                const isJoined = myGroups.some(group => 
                    group.id.includes(code) || 
                    (group.inviteCode && group.inviteCode === code)
                );

                let groupInfo = null;
                let status = 'loading';
                let error = null;

                if (isJoined) {
                    status = 'joined';
                    // 尝试从已加入的群组中获取信息
                    const joinedGroup = myGroups.find(group => 
                        group.id.includes(code) || 
                        (group.inviteCode && group.inviteCode === code)
                    );
                    if (joinedGroup) {
                        groupInfo = {
                            id: joinedGroup.id,
                            subject: joinedGroup.name || joinedGroup.subject,
                            size: joinedGroup.size || 0,
                            desc: joinedGroup.desc || '',
                            // 其他已加入群组的信息可能不完整
                        };
                    }
                } else {
                    try {
                        groupInfo = await WPP.group.getGroupInfoFromInviteCode(code);
                        status = 'not-joined';
                    } catch (err) {
                        console.error(`获取群组信息失败 ${code}:`, err);
                        error = err.message;
                        status = 'error';
                    }
                }

                this.groupsData.set(code, {
                    name: name || (groupInfo ? groupInfo.subject : '未知群组'),
                    url,
                    code,
                    info: groupInfo,
                    status,
                    error,
                    isJoined
                });

            } catch (error) {
                console.error(`处理群组失败 ${code}:`, error);
                this.groupsData.set(code, {
                    name: name || '未知群组',
                    url,
                    code,
                    info: null,
                    status: 'error',
                    error: error.message,
                    isJoined: false
                });
            }
        }
    },

    // 新增：获取我的群组列表
    getMyGroups: async function() {
        try {
            if (!window.WPP || !WPP.group || typeof WPP.group.list !== 'function') {
                // 环境不支持该方法时静默返回空列表，避免报错日志
                return [];
            }
            return await WPP.group.list();
        } catch (error) {
            console.error('获取群组列表失败:', error);
            return [];
        }
    },

    // 新增：渲染群组列表
    renderGroupsList: function() {
        const groupsList = document.getElementById('groupsList');
        if (!groupsList) return;

        groupsList.innerHTML = '';

        for (const [code, groupData] of this.groupsData) {
            const item = this.createGroupPreviewItem(groupData);
            groupsList.appendChild(item);
        }
    },

    // 新增：创建群组预览项目
    createGroupPreviewItem: function(groupData) {
        const { name, url, code, info, status, error, isJoined } = groupData;
        
        const item = document.createElement('div');
        item.className = 'group-preview-item';
        item.dataset.code = code;

        const statusClass = status;
        const statusText = {
            'joined': '已加入',
            'not-joined': '未加入',
            'error': '错误',
            'loading': '加载中...'
        };

        const joinButtonHtml = status === 'joined' 
            ? `<button class="group-action-btn joined" disabled>已加入</button>`
            : status === 'not-joined'
            ? `<button class="group-action-btn join" data-invite-code="${code}">加入群组</button>`
            : '';

        item.innerHTML = `
            <div class="group-preview-header">
                <div class="group-preview-title">
                    <h6 class="group-name">${name}</h6>
                    <span class="group-status ${statusClass}">${statusText[status]}</span>
                </div>
                <div class="group-actions">
                    <button class="group-action-btn refresh" data-invite-code="${code}">刷新</button>
                    ${joinButtonHtml}
                </div>
            </div>
            ${info ? `
                <div class="group-preview-details">
                    <div class="group-detail-row">
                        <span class="group-detail-label">名称:</span>
                        <span class="group-detail-value" title="可选中复制">${info.subject || '未知'}</span>
                    </div>
                    <div class="group-detail-row">
                        <span class="group-detail-label">成员:</span>
                        <span class="group-detail-value" title="可选中复制">${info.size || 0}人</span>
                    </div>
                    ${info.desc ? `
                        <div class="group-detail-row">
                            <span class="group-detail-label">描述:</span>
                        </div>
                        <div class="group-description" title="可选中复制" ${info.desc.length > 80 ? 'data-scrollable="true"' : ''}>${info.desc}</div>
                    ` : ''}
                    <div class="group-detail-row">
                        <span class="group-detail-label">链接:</span>
                        <span class="group-detail-value" title="可选中复制">${url}</span>
                    </div>
                </div>
                <button class="expand-toggle">详情</button>
            ` : error ? `
                <div class="group-preview-details expanded">
                    <div class="group-detail-row">
                        <span class="group-detail-label">错误:</span>
                        <span class="group-detail-value" style="color: #f44336;">${error}</span>
                    </div>
                </div>
            ` : ''}
        `;

        return item;
    },

    // 新增：加入单个群组
    joinSingleGroup: async function(inviteCode, buttonElement) {
        if (!inviteCode) return;

        const originalText = buttonElement.innerHTML;
        buttonElement.innerHTML = '<span class="loading-spinner"></span>加入中...';
        buttonElement.disabled = true;

        try {
            await WPP.group.join(inviteCode);
            
            // 更新状态
            const groupData = this.groupsData.get(inviteCode);
            if (groupData) {
                groupData.status = 'joined';
                groupData.isJoined = true;
            }

            // 更新UI
            buttonElement.className = 'group-action-btn joined';
            buttonElement.innerHTML = '已加入';
            buttonElement.disabled = true;

            // 更新状态标签
            const statusElement = buttonElement.closest('.group-preview-item').querySelector('.group-status');
            statusElement.className = 'group-status joined';
            statusElement.textContent = '已加入';

            WA_JS_Panel.showToast('成功加入群组！', 3000);

        } catch (error) {
            console.error('加入群组失败:', error);
            buttonElement.innerHTML = originalText;
            buttonElement.disabled = false;
            WA_JS_Panel.showToast('加入群组失败: ' + error.message, 5000);
        }
    },

    // 新增：加入所有可用群组
    joinAllGroups: async function() {
        const availableGroups = Array.from(this.groupsData.values()).filter(group => 
            group.status === 'not-joined'
        );

        if (availableGroups.length === 0) {
            WA_JS_Panel.showToast('没有可加入的群组', 3000);
            return;
        }

        const joinAllBtn = document.getElementById(this.config.joinAllGroupsId);
        const originalText = joinAllBtn.innerHTML;
        joinAllBtn.innerHTML = '<span class="loading-spinner"></span>批量加入中...';
        joinAllBtn.disabled = true;

        let successCount = 0;
        let failCount = 0;

        try {
            for (let i = 0; i < availableGroups.length; i++) {
                const group = availableGroups[i];
                
                try {
                    await WPP.group.join(group.code);
                    
                    // 更新状态
                    group.status = 'joined';
                    group.isJoined = true;
                    
                    successCount++;
                    
                    // 更新对应的按钮
                    const groupItem = document.querySelector(`[data-code="${group.code}"]`);
                    if (groupItem) {
                        const joinBtn = groupItem.querySelector('.group-action-btn.join');
                        if (joinBtn) {
                            joinBtn.className = 'group-action-btn joined';
                            joinBtn.innerHTML = '已加入';
                            joinBtn.disabled = true;
                        }
                        
                        const statusElement = groupItem.querySelector('.group-status');
                        if (statusElement) {
                            statusElement.className = 'group-status joined';
                            statusElement.textContent = '已加入';
                        }
                    }

                    console.log(`成功加入群组: ${group.name}`);
                    
                } catch (error) {
                    console.error(`加入群组失败 ${group.name}:`, error);
                    failCount++;
                }

                // 添加延迟避免过快请求
                if (i < availableGroups.length - 1) {
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
            }

            const message = `批量加入完成！成功: ${successCount}，失败: ${failCount}`;
            WA_JS_Panel.showToast(message, 6000);

        } catch (error) {
            console.error('批量加入群组过程中发生错误:', error);
            WA_JS_Panel.showToast('批量加入过程中发生错误', 5000);
        } finally {
            joinAllBtn.innerHTML = originalText;
            joinAllBtn.disabled = false;
        }
    },

    // 新增：刷新所有群组信息
    refreshAllGroupInfo: async function() {
        const refreshBtn = document.getElementById(this.config.refreshGroupInfoId);
        const originalText = refreshBtn.innerHTML;
        refreshBtn.innerHTML = '<span class="loading-spinner"></span>刷新中...';
        refreshBtn.disabled = true;

        try {
            const groupLinks = Array.from(this.groupsData.values()).map(group => ({
                name: group.name,
                url: group.url,
                code: group.code
            }));

            await this.fetchGroupsInfo(groupLinks);
            this.renderGroupsList();
            
            WA_JS_Panel.showToast('群组信息已刷新', 3000);

        } catch (error) {
            console.error('刷新群组信息失败:', error);
            WA_JS_Panel.showToast('刷新失败: ' + error.message, 5000);
        } finally {
            refreshBtn.innerHTML = originalText;
            refreshBtn.disabled = false;
        }
    },

    // 新增：刷新单个群组信息
    refreshSingleGroupInfo: async function(inviteCode) {
        const groupData = this.groupsData.get(inviteCode);
        if (!groupData) return;

        const groupItem = document.querySelector(`[data-code="${inviteCode}"]`);
        const refreshBtn = groupItem?.querySelector('.group-action-btn.refresh');
        
        if (refreshBtn) {
            const originalText = refreshBtn.innerHTML;
            refreshBtn.innerHTML = '<span class="loading-spinner"></span>';
            refreshBtn.disabled = true;

            try {
                // 重新获取群组信息
                const myGroups = await this.getMyGroups();
                const isJoined = myGroups.some(group => 
                    group.id.includes(inviteCode) || 
                    (group.inviteCode && group.inviteCode === inviteCode)
                );

                let groupInfo = null;
                let status = 'loading';
                let error = null;

                if (isJoined) {
                    status = 'joined';
                    const joinedGroup = myGroups.find(group => 
                        group.id.includes(inviteCode) || 
                        (group.inviteCode && group.inviteCode === inviteCode)
                    );
                    if (joinedGroup) {
                        groupInfo = {
                            id: joinedGroup.id,
                            subject: joinedGroup.name || joinedGroup.subject,
                            size: joinedGroup.size || 0,
                            desc: joinedGroup.desc || '',
                        };
                    }
                } else {
                    try {
                        groupInfo = await WPP.group.getGroupInfoFromInviteCode(inviteCode);
                        status = 'not-joined';
                    } catch (err) {
                        console.error(`获取群组信息失败 ${inviteCode}:`, err);
                        error = err.message;
                        status = 'error';
                    }
                }

                // 更新数据
                groupData.info = groupInfo;
                groupData.status = status;
                groupData.error = error;
                groupData.isJoined = isJoined;

                // 重新渲染这个群组项目
                const newItem = this.createGroupPreviewItem(groupData);
                groupItem.replaceWith(newItem);

                WA_JS_Panel.showToast('群组信息已刷新', 2000);

            } catch (error) {
                console.error('刷新群组信息失败:', error);
                WA_JS_Panel.showToast('刷新失败: ' + error.message, 3000);
            } finally {
                // 恢复按钮状态
                const newRefreshBtn = document.querySelector(`[data-code="${inviteCode}"] .group-action-btn.refresh`);
                if (newRefreshBtn) {
                    newRefreshBtn.innerHTML = '刷新';
                    newRefreshBtn.disabled = false;
                }
            }
        }
    },

    showCreateGroupModal: function() {
        document.getElementById(this.config.createGroupModalId).style.display = 'block';
        document.getElementById(this.config.groupNameInputId).focus();
    },

    createGroup: async function() {
        const groupName = document.getElementById(this.config.groupNameInputId).value;
        const participantsInput = document.getElementById(this.config.participantsInputId).value;
        const isBatchCreate = document.getElementById(this.config.batchCreateCheckboxId).checked;
        const groupCount = isBatchCreate ? parseInt(document.getElementById(this.config.groupCountInputId).value) : 1;
        const isRecursiveNaming = document.getElementById(this.config.recursiveNamingCheckboxId).checked;
        const creationInterval = parseInt(document.getElementById(this.config.creationIntervalId).value) || this.config.defaultCreationInterval;

        const participantIds = this.formatParticipants(participantsInput);

        if (!groupName || participantIds.length === 0) {
            if (typeof ChatFunctions !== 'undefined' && WA_JS_Panel.showToast) {
                WA_JS_Panel.showToast('请输入群组名称和至少一个参与者');
            } else {
                alert('请输入群组名称和至少一个参与者');
            }
            return;
        }

        let baseGroupName = groupName;
        let startNumber = 1;

        // 检查群组名称是否已包含数字
        const match = groupName.match(/(\d+)$/);
        if (match) {
            baseGroupName = groupName.slice(0, match.index);
            startNumber = parseInt(match[1]);
        }

        let successCount = 0;
        let failCount = 0;

        for (let i = 0; i < groupCount; i++) {
            let currentGroupName;
            if (isRecursiveNaming) {
                currentGroupName = `${baseGroupName}${startNumber + i}`;
            } else {
                currentGroupName = groupName;
            }

            try {
                const result = await WPP.group.create(currentGroupName, participantIds);
                console.log(`群组创建成功: ${currentGroupName}`);
                console.log('群组ID:', result.gid.toString());
                successCount++;
            } catch (error) {
                console.error(`群组创建失败: ${currentGroupName}`, error);
                failCount++;
            }

            if (i < groupCount - 1) {
                await new Promise(resolve => setTimeout(resolve, creationInterval));
            }
        }

        const message = `群组创建完成: ${successCount} 个成功, ${failCount} 个失败`;
        WA_JS_Panel.showToast(message, 6000);
        
        this.closeModal(this.config.createGroupModalId);
    },

    clearLinks: function() {
        document.getElementById(this.config.groupLinksInputId).value = '';
        document.getElementById(this.config.groupPreviewContainerId).style.display = 'none';
        this.groupsData.clear();
        this.updateGroupCount();
    },

    formatParticipants: function(input) {
        // 分割输入（按换行或逗号）
        const participants = input.split(/[\n,]+/);
        
        // 处理每个参与者的电话号码
        return participants.map(participant => {
            // 移除所有非数字字符
            const cleaned = participant.replace(/\D/g, '');
            
            // 如果清理后的号码为空，跳过
            if (!cleaned) return null;
            
            // 添加 @c.us 后缀
            return `${cleaned}@c.us`;
        }).filter(Boolean); // 移除任何 null 值
    },

    extractGroupLinks: function(text) {
        const linkRegex = /https:\/\/chat\.whatsapp\.com\/\S+/g;
        return text.match(linkRegex) || [];
    },

    extractInviteCode: function(link) {
        const match = link.match(/https:\/\/chat\.whatsapp\.com\/(\S+)/);
        return match ? match[1] : null;
    },
        
    automationManager: {
        async getCurrentGroupId() {
            try {
                // 首先检查automationManager的currentGroupId
                if (this.currentGroupId) {
                    return this.currentGroupId;
                }
                
                // 然后检查GroupFunctions的currentGroupId
                if (window.WA_JS_PANEL_GROUP_FUNCTIONS.currentGroupId) {
                    this.currentGroupId = window.WA_JS_PANEL_GROUP_FUNCTIONS.currentGroupId;
                    return this.currentGroupId;
                }
                
                // 从DOM中获取选中的群组
                const selectedGroup = document.querySelector('.group-item.selected');
                if (selectedGroup && selectedGroup.dataset.id) {
                    this.currentGroupId = selectedGroup.dataset.id;
                    return this.currentGroupId;
                }
                
                throw new Error('未选择群组，请先选择一个群组');
            } catch (error) {
                console.error('获取当前群组ID失败:', error);
                throw new Error('未选择群组，请先选择一个群组');
            }
        },
    }
};

// Expose the GroupFunctions globally for HTML onclick calls
window.GroupFunctions = GroupFunctions;