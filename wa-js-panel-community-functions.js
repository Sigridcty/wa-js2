const CommunityFunctions = {
    config: {
        communityNameInputId: 'communityNameInput',
        communityDescriptionInputId: 'communityDescriptionInput',
        createCommunityModalId: 'createCommunityModal',
        confirmCreateCommunityId: 'confirmCreateCommunity',
        communityDetailModalId: 'communityDetailModal',
        defaultCreationInterval: 1000
    },

    init: async function() {
        console.log('Initializing CommunityFunctions...');
        
        // 获取IDBHelper引用，如果需要的话
        this.IDBHelper = window.IDBHelper || null;
        
        try {
            const htmlContent = `
                <div class="community-container">
                    <div class="search-header">
                        <input type="text" id="searchCommunity" placeholder="搜索社区..." class="search-input">
                        <button id="createCommunityBtn" class="create-btn">+ 创建社区</button>
                    </div>

                    <div id="communityList" class="community-list"></div>

                    <!-- 创建社区模态框 -->
                    <div id="${this.config.createCommunityModalId}" class="modal">
                        <div class="modal-content">
                            <div class="modal-header">
                                <h3>创建社区</h3>
                                <span class="close">&times;</span>
                            </div>
                            <div class="modal-body">
                                <div class="form-group">
                                    <label>社区名称</label>
                                    <input type="text" id="${this.config.communityNameInputId}" placeholder="请输入社区名称（必填）">
                                </div>
                                <div class="form-group">
                                    <label>社区描述</label>
                                    <textarea id="${this.config.communityDescriptionInputId}" placeholder="请输入社区描述（可选）"></textarea>
                                </div>
                                
                                <!-- 批量创建选项 -->
                                <div class="batch-create-section">
                                    <label class="checkbox-container batch-create-toggle">
                                        <input type="checkbox" class="batch-checkbox">
                                        <span>批量创建</span>
                                    </label>
                                    <div class="batch-options" style="display: none;">
                                        <div class="form-group">
                                            <label>创建数量</label>
                                            <input type="number" class="community-count" min="1" value="1" max="100">
                                        </div>
                                        <div class="form-group">
                                            <label class="checkbox-container">
                                                <input type="checkbox" class="recursive-naming">
                                                <span>递增名称</span>
                                            </label>
                                            <small class="help-text">例如：测试社区1, 测试社区2, ...</small>
                                        </div>
                                        <div class="form-group">
                                            <label>创建间隔(毫秒)</label>
                                            <input type="number" class="creation-interval" min="1000" value="1000">
                                            <small class="help-text">建议不小于1000毫秒</small>
                                        </div>
                                    </div>
                                </div>

                                <!-- 群组选择（可选） -->
                                <div class="form-group">
                                    <label>选择要添加的群组（可选）</label>
                                    <div class="group-selector">
                                        <input type="text" id="groupSearchInput" placeholder="搜索群组...">
                                        <div id="groupList" class="group-list"></div>
                                    </div>
                                </div>

                                <button id="${this.config.confirmCreateCommunityId}" class="confirm-btn">创建社区</button>
                            </div>
                        </div>
                    </div>

                    <!-- 社区详情模态框 -->
                    <div id="${this.config.communityDetailModalId}" class="modal">
                        <div class="modal-content modal-lg">
                            <div class="modal-header">
                                <h3 id="detailCommunityName"></h3>
                                <span class="close">&times;</span>
                            </div>
                            <div class="modal-body" id="communityDetailContent"></div>
                        </div>
                    </div>
                </div>
            `;
            
            if (window.WA_JS_Panel && typeof window.WA_JS_Panel.addFunctionToPanel === 'function') {
                WA_JS_Panel.addFunctionToPanel('community', htmlContent);
                this.addStyles();
                this.bindEvents();
                this.loadCommunities();
                console.log('CommunityFunctions initialization complete');
                return true;
            } else {
                console.log('WA_JS_Panel not available, initialization incomplete');
                return false;
            }
        } catch (error) {
            console.error('CommunityFunctions initialization failed:', error);
            return false;
        }
    },

    addStyles: function() {
        const styleId = 'communityFunctions-styles';
        if (document.getElementById(styleId)) return;

        const style = document.createElement('style');
        style.id = styleId;
        style.textContent = `
            .community-container {
                padding: 16px;
            }

            .search-header {
                margin-bottom: 16px;
            }

            .search-input {
                width: 94%;
                padding: 8px 12px;
                border: 1px solid #e0e0e0;
                border-radius: 6px;
                margin-bottom: 12px;
                outline: none;
            }

            .search-input:focus {
                border-color: #25d366 !important;
                box-shadow: 0 0 0 2px rgba(37,211,102,0.1) !important;
            }

            .create-btn {
                width: 100%;
                padding: 10px;
                background: #25d366;
                color: white;
                border: none;
                border-radius: 6px;
                cursor: pointer;
                font-weight: 500;
            }

            .create-btn:hover {
                background: #1ea854;
            }

            .community-list {
                max-height: 450px;
                overflow-y: auto;
                border: 1px solid #eee;
                border-radius: 8px;
                padding: 8px;
            }

            .community-item {
                padding: 12px;
                border: 1px solid #eee;
                border-radius: 6px;
                margin-bottom: 8px;
                cursor: pointer;
                transition: all 0.2s;
            }

            .community-item:hover {
                background: #f5f5f5;
                border-color: #ddd;
            }

            .community-name {
                font-weight: 500;
                margin-bottom: 4px;
            }

            .community-info {
                font-size: 12px;
                color: #666;
            }

            .modal {
                display: none;
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background: rgba(0,0,0,0.5);
                z-index: 1000;
            }

            .modal-content {
                position: relative;
                background: white;
                margin: 5% auto;
                padding: 20px;
                width: 90%;
                max-width: 500px;
                border-radius: 8px;
                box-shadow: 0 2px 10px rgba(0,0,0,0.1);
            }

            .modal-lg {
                max-width: 800px;
            }

            .modal-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                margin-bottom: 20px;
                padding-bottom: 12px;
                border-bottom: 1px solid #eee;
            }

            .close {
                font-size: 24px;
                cursor: pointer;
                color: #666;
            }

            .form-group {
                margin-bottom: 16px;
            }

            .form-group label {
                display: block;
                margin-bottom: 8px;
            }

            .form-group input:not([type="checkbox"]),
            .form-group textarea {
                width: 90%;
                padding: 8px 12px;
                border: 1px solid #e0e0e0;
                border-radius: 6px;
            }

            .action-buttons {
                display: grid;
                grid-template-columns: repeat(3, 1fr);
                gap: 12px;
                margin-bottom: 24px;
            }

            .action-btn {
                padding: 12px;
                background: #f5f5f5;
                border: none;
                border-radius: 6px;
                cursor: pointer;
                transition: background 0.2s;
            }

            .action-btn:hover {
                background: #eee;
            }

            .subgroups-list {
                margin-top: 16px;
            }

            .subgroup-item {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 16px;
                background: #fff;
                border: 1px solid #eee;
                border-radius: 8px;
                margin-bottom: 12px;
                transition: all 0.2s;
            }

            .subgroup-item:hover {
                border-color: #25d366;
                box-shadow: 0 2px 8px rgba(37,211,102,0.1);
            }

            .subgroup-info {
                flex: 1;
            }

            .subgroup-meta {
                font-size: 12px;
                color: #666;
                margin-top: 4px;
            }

            .subgroup-actions {
                display: flex;
                gap: 8px;
            }

            .action-btn {
                padding: 8px 12px;
                border: none;
                border-radius: 6px;
                cursor: pointer;
                transition: all 0.2s;
                display: flex;
                align-items: center;
                gap: 8px;
            }

            .info-btn {
                background: #e3f2fd;
                color: #1976d2;
            }

            .info-btn:hover {
                background: #bbdefb;
            }

            .participants-preview {
                display: flex;
                gap: 8px;
                margin-top: 12px;
            }

            .participant-avatar {
                width: 36px;
                height: 36px;
                border-radius: 50%;
                background: #25d366;
                color: white;
                display: flex;
                align-items: center;
                justify-content: center;
                font-weight: 500;
            }

            .participant-avatar.more {
                background: #f5f5f5;
                color: #666;
            }

            /* 添加动画效果 */
            .modal-content {
                animation: slideIn 0.3s ease;
            }

            @keyframes slideIn {
                from {
                    transform: translateY(-20px);
                    opacity: 0;
                }
                to {
                    transform: translateY(0);
                    opacity: 1;
                }
            }

            .batch-create-section {
                width: 89%;
                margin-top: 20px;
                padding: 15px;
                background: #f8f9fa;
                border-radius: 8px;
                border: 1px solid #e9ecef;
            }

            .batch-options {
                margin-top: 15px;
                padding: 15px;
                background: #fff;
                border-radius: 6px;
                box-shadow: 0 2px 4px rgba(0,0,0,0.05);
            }

            .batch-options .form-group {
                margin-bottom: 15px;
            }

            .batch-options input[type="number"] {
                width: 90%;
                padding: 8px;
                border: 1px solid #ddd;
                border-radius: 4px;
            }

            .checkbox-container {
                display: flex;
                align-items: center;
                margin: 10px 0;
                cursor: pointer;
            }

            .checkbox-container input[type="checkbox"] {
                margin-right: 8px;
                cursor: pointer;
            }

            .checkbox-container span {
                cursor: pointer;
            }

            .confirm-btn {
                width: 100%;
                padding: 12px;
                background: #25d366;
                color: white;
                border: none;
                border-radius: 6px;
                cursor: pointer;
                margin-top: 20px;
                font-weight: 500;
                transition: background 0.2s;
            }

            .confirm-btn:hover {
                background: #128C7E;
            }

            .help-text {
                display: block;
                margin-top: 4px;
                color: #6c757d;
                font-size: 12px;
            }

            input[type="number"] {
                width: 100%;
                padding: 8px 12px;
                border: 1px solid #ced4da;
                border-radius: 4px;
                transition: border-color 0.15s ease-in-out;
            }

            input[type="number"]:focus {
                border-color: #80bdff;
                outline: 0;
                box-shadow: 0 0 0 0.2rem rgba(0,123,255,.25);
            }

            /* 修改按钮样式，使用 !important 确保样式优先级 */
            .community-container .subgroup-actions .info-btn {
                padding: 8px 16px !important;
                background: #e3f2fd !important;
                color: #1976d2 !important;
                border: none !important;
                border-radius: 6px !important;
                cursor: pointer !important;
                font-weight: 500 !important;
                display: flex !important;
                align-items: center !important;
                gap: 6px !important;
                transition: all 0.2s !important;
                box-shadow: 0 2px 4px rgba(25,118,210,0.1) !important;
            }

            .community-container .subgroup-actions .info-btn:hover {
                background: #bbdefb !important;
                box-shadow: 0 4px 8px rgba(25,118,210,0.2) !important;
                transform: translateY(-1px) !important;
            }

            .community-container .subgroup-actions .remove-btn {
                padding: 8px 16px !important;
                color: #dc3545 !important;
                background: #fff !important;
                border: 1px solid #dc3545 !important;
                border-radius: 6px !important;
                cursor: pointer !important;
                font-weight: 500 !important;
                display: flex !important;
                align-items: center !important;
                gap: 6px !important;
                transition: all 0.2s !important;
            }

            .community-container .subgroup-actions .remove-btn:hover {
                background: #dc3545 !important;
                color: #fff !important;
                box-shadow: 0 4px 8px rgba(220,53,69,0.2) !important;
                transform: translateY(-1px) !important;
            }

            /* 自定义滚动条 */
            .community-list::-webkit-scrollbar {
                width: 6px;
            }

            .community-list::-webkit-scrollbar-track {
                background: #f1f1f1;
                border-radius: 3px;
            }

            .community-list::-webkit-scrollbar-thumb {
                background: #888;
                border-radius: 3px;
            }

            .community-list::-webkit-scrollbar-thumb:hover {
                background: #666;
            }

            .announcement-section {
                background: #f8f9fa;
                padding: 16px;
                border-radius: 8px;
                margin-bottom: 20px;
            }

            .subgroup-item {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 16px;
                background: #fff;
                border: 1px solid #eee;
                border-radius: 8px;
                margin-bottom: 12px;
                transition: all 0.2s;
            }

            .subgroup-item:hover {
                border-color: #25d366;
                box-shadow: 0 2px 8px rgba(37,211,102,0.1);
            }

            .subgroup-info {
                flex: 1;
            }

            .subgroup-meta {
                font-size: 12px;
                color: #666;
                margin-top: 4px;
            }

            .subgroup-actions {
                display: flex;
                gap: 8px;
            }

            .action-btn {
                padding: 8px 12px;
                border: none;
                border-radius: 6px;
                cursor: pointer;
                transition: all 0.2s;
                display: flex;
                align-items: center;
                gap: 8px;
            }

            .info-btn {
                background: #e3f2fd;
                color: #1976d2;
            }

            .info-btn:hover {
                background: #bbdefb;
            }

            .participants-preview {
                display: flex;
                gap: 8px;
                margin-top: 12px;
            }

            .participant-avatar {
                width: 36px;
                height: 36px;
                border-radius: 50%;
                background: #25d366;
                color: white;
                display: flex;
                align-items: center;
                justify-content: center;
                font-weight: 500;
            }

            .participant-avatar.more {
                background: #f5f5f5;
                color: #666;
            }

            /* 添加动画效果 */
            .modal-content {
                animation: slideIn 0.3s ease;
            }

            @keyframes slideIn {
                from {
                    transform: translateY(-20px);
                    opacity: 0;
                }
                to {
                    transform: translateY(0);
                    opacity: 1;
                }
            }

            .batch-create-section {
                width: 89%;
                margin-top: 20px;
                padding: 15px;
                background: #f8f9fa;
                border-radius: 8px;
                border: 1px solid #e9ecef;
            }

            .batch-options {
                margin-top: 15px;
                padding: 15px;
                background: #fff;
                border-radius: 6px;
                box-shadow: 0 2px 4px rgba(0,0,0,0.05);
            }

            .batch-options .form-group {
                margin-bottom: 15px;
            }

            .batch-options input[type="number"] {
                width: 90%;
                padding: 8px;
                border: 1px solid #ddd;
                border-radius: 4px;
            }

            .checkbox-container {
                display: flex;
                align-items: center;
                margin: 10px 0;
                cursor: pointer;
            }

            .checkbox-container input[type="checkbox"] {
                margin-right: 8px;
                cursor: pointer;
            }

            .checkbox-container span {
                cursor: pointer;
            }

            .confirm-btn {
                width: 100%;
                padding: 12px;
                background: #25d366;
                color: white;
                border: none;
                border-radius: 6px;
                cursor: pointer;
                margin-top: 20px;
                font-weight: 500;
                transition: background 0.2s;
            }

            .confirm-btn:hover {
                background: #128C7E;
            }

            .help-text {
                display: block;
                margin-top: 4px;
                color: #6c757d;
                font-size: 12px;
            }

            input[type="number"] {
                width: 100%;
                padding: 8px 12px;
                border: 1px solid #ced4da;
                border-radius: 4px;
                transition: border-color 0.15s ease-in-out;
            }

            input[type="number"]:focus {
                border-color: #80bdff;
                outline: 0;
                box-shadow: 0 0 0 0.2rem rgba(0,123,255,.25);
            }

            /* 修改按钮样式，使用 !important 确保样式优先级 */
            .community-container .subgroup-actions .info-btn {
                background: #e3f2fd !important;
                color: #1976d2 !important;
                padding: 8px 12px !important;
                border: none !important;
                border-radius: 6px !important;
                cursor: pointer !important;
                transition: all 0.2s !important;
                display: flex !important;
                align-items: center !important;
                gap: 8px !important;
            }

            .community-container .subgroup-actions .info-btn:hover {
                background: #bbdefb !important;
            }

            .community-container .subgroup-actions .remove-btn {
                padding: 6px 12px !important;
                color: #dc3545 !important;
                background: none !important;
                border: none !important;
                border-radius: 4px !important;
                cursor: pointer !important;
            }

            .community-container .subgroup-actions .remove-btn:hover {
                background: #ffebee !important;
            }
        `;
        document.head.appendChild(style);
        
        // 添加深色模式特定样式
        const darkStyleId = 'communityFunctions-dark-styles';
        if (!document.getElementById(darkStyleId)) {
            const darkStyle = document.createElement('style');
            darkStyle.id = darkStyleId;
            darkStyle.textContent = `
                /* 社区功能深色模式适配 */
                [data-theme="dark"] .community-container {
                    background-color: var(--wa-background-default);
                    color: var(--wa-text-primary);
                }
                
                [data-theme="dark"] .search-input {
                    background-color: var(--wa-input-background);
                    color: var(--wa-text-primary);
                    border-color: var(--wa-border-color);
                }
                
                [data-theme="dark"] .search-input:focus {
                    border-color: var(--wa-button-primary-background);
                }
                
                [data-theme="dark"] .create-btn {
                    background-color: var(--wa-button-primary-background);
                    color: var(--wa-button-primary-text);
                }
                
                [data-theme="dark"] .create-btn:hover {
                    background-color: var(--wa-button-primary-hover);
                }
                
                [data-theme="dark"] .community-list {
                    border-color: var(--wa-border-color);
                    background-color: var(--wa-background-default);
                }
                
                [data-theme="dark"] .community-item {
                    border-color: var(--wa-border-color);
                    background-color: var(--wa-background-default);
                }
                
                [data-theme="dark"] .community-item:hover {
                    background-color: var(--wa-background-default-hover);
                }
                
                [data-theme="dark"] .community-info {
                    color: var(--wa-text-secondary);
                }
                
                [data-theme="dark"] .modal-content {
                    background-color: var(--wa-modal-background);
                    color: var(--wa-text-primary);
                }
                
                [data-theme="dark"] .modal-header {
                    border-bottom-color: var(--wa-border-color);
                }
                
                [data-theme="dark"] .close {
                    color: var(--wa-text-secondary);
                }
                
                [data-theme="dark"] .form-group input:not([type="checkbox"]),
                [data-theme="dark"] .form-group textarea {
                    background-color: var(--wa-input-background);
                    color: var(--wa-text-primary);
                    border-color: var(--wa-border-color);
                }
                
                [data-theme="dark"] .action-btn {
                    background-color: var(--wa-background-default-hover);
                    color: var(--wa-text-primary);
                }
                
                [data-theme="dark"] .action-btn:hover {
                    background-color: var(--wa-button-primary-hover);
                    color: var(--wa-button-primary-text);
                }
                
                [data-theme="dark"] .subgroup-item {
                    background-color: var(--wa-background-default);
                    border-color: var(--wa-border-color);
                }
                
                [data-theme="dark"] .subgroup-meta {
                    color: var(--wa-text-secondary);
                }
                
                [data-theme="dark"] .subgroup-info {
                    color: var(--wa-text-primary);
                }
                
                [data-theme="dark"] .info-btn {
                    background-color: var(--wa-background-default-hover) !important;
                    color: var(--wa-text-primary) !important;
                }
                
                [data-theme="dark"] .info-btn:hover {
                    background-color: var(--wa-button-primary-background) !important;
                    color: var(--wa-button-primary-text) !important;
                }
                
                [data-theme="dark"] .confirm-btn {
                    background-color: var(--wa-button-primary-background);
                    color: var(--wa-button-primary-text);
                }
                
                [data-theme="dark"] .confirm-btn:hover {
                    background-color: var(--wa-button-primary-hover);
                }
                
                [data-theme="dark"] .help-text {
                    color: var(--wa-text-secondary);
                }
                
                [data-theme="dark"] .batch-create-section {
                    background-color: var(--wa-background-default-hover);
                    border-color: var(--wa-border-color);
                }
                
                [data-theme="dark"] .batch-options {
                    background-color: var(--wa-background-default);
                }
                
                [data-theme="dark"] input[type="number"] {
                    background-color: var(--wa-input-background);
                    color: var(--wa-text-primary);
                    border-color: var(--wa-border-color);
                }
                
                [data-theme="dark"] .checkbox-container {
                    color: var(--wa-text-primary);
                }
            `;
            document.head.appendChild(darkStyle);
        }
    },

    renderCommunityList: function() {
        const listElement = document.getElementById('communityList');
        if (!listElement) return;

        if (!this.communities || this.communities.length === 0) {
            listElement.innerHTML = `
                <div class="empty-state">暂无社区</div>
            `;
            return;
        }

        listElement.innerHTML = this.communities.map(community => {
            try {
                // 确保安全地访问属性
                const communityId = community.id?._serialized || 'unknown';
                const communityName = community.name || '未命名社区';
                const subgroupCount = Array.isArray(community.subgroups) ? community.subgroups.length : 0;
                
                return `
                    <div class="community-item" data-id="${communityId}">
                        <div class="community-name">${communityName}</div>
                        <div class="community-info">
                            ${subgroupCount} 个子群组
                        </div>
                    </div>
                `;
            } catch (e) {
                console.error('渲染社区项目失败:', e, community);
                return ''; // 返回空字符串，跳过渲染失败的项目
            }
        }).filter(html => html).join(''); // 过滤掉空字符串

        // 绑定点击事件
        const self = this;
        listElement.querySelectorAll('.community-item').forEach(item => {
            const communityId = item.dataset.id;
            if (communityId && communityId !== 'unknown') {
                item.addEventListener('click', function() {
                    self.showCommunityDetail(communityId);
                });
            }
        });
    },

    showCommunityDetail: async function(communityId) {
        const modal = document.getElementById(this.config.communityDetailModalId);
        const nameElement = document.getElementById('detailCommunityName');
        const contentElement = document.getElementById('communityDetailContent');

        modal.style.display = 'block';
        contentElement.innerHTML = '<div class="loading">加载中...</div>';

        try {
            // 获取完整的社区信息
            const community = await WPP.chat.get(communityId);
            
            // 获取子群组信息
            const subgroupIds = await WPP.community.getSubgroups(communityId) || [];
            const subgroups = await Promise.all(
                subgroupIds.map(async (groupId) => {
                    try {
                        const groupChat = await WPP.chat.get(groupId._serialized || groupId.toString());
                        const participants = await WPP.group.getParticipants(groupId._serialized || groupId.toString());
                        return {
                            ...groupChat,
                            participants,
                            id: groupId._serialized || groupId.toString()
                        };
                    } catch (e) {
                        console.warn('获取群组详情失败:', e);
                        return null;
                    }
                })
            ).then(groups => groups.filter(g => g !== null));

            // 获取公告群组
            let announcementGroup;
            try {
                const announcementGroupId = await WPP.community.getAnnouncementGroup(communityId);
                if (announcementGroupId) {
                    announcementGroup = await WPP.chat.get(announcementGroupId._serialized || announcementGroupId.toString());
                }
            } catch (e) {
                console.warn('获取公告群组失败:', e);
            }

            // 获取参与者
            const participants = await WPP.community.getParticipants(communityId) || [];

            nameElement.textContent = community.name || '未命名社区';
            
            // 渲染详情内容
            contentElement.innerHTML = `
                <div class="action-buttons">
                    <button class="action-btn" id="addSubgroupBtn">
                        <i class="fas fa-plus"></i> 添加子群组
                    </button>
                    <button class="action-btn" id="adminSettingsBtn">
                        <i class="fas fa-users-cog"></i> 管理员设置
                    </button>
                    <button class="action-btn danger-btn" id="deactivateBtn">
                        <i class="fas fa-power-off"></i> 停用社区
                    </button>
                </div>

                ${announcementGroup ? `
                    <div class="announcement-section">
                        <h4>公告群组</h4>
                        <div class="announcement-group">
                            ${announcementGroup.name || '未命名公告群'}
                        </div>
                    </div>
                ` : ''}

                <div class="subgroups-section">
                    <h4>子群组 (${subgroups.length})</h4>
                    <div class="subgroups-list">
                        ${subgroups.map(group => `
                            <div class="subgroup-item" data-group-id="${group.id}">
                                <div class="subgroup-info">
                                    <div class="subgroup-name">${group.name || '未命名群组'}</div>
                                    <div class="subgroup-meta">
                                        ${group.participants ? `${group.participants.length} 位成员` : '加载中...'}
                                    </div>
                                </div>
                                <div class="subgroup-actions">
                                    <button class="action-btn info-btn view-details" data-group-id="${group.id}">
                                        <i class="fas fa-info-circle"></i> 详情
                                    </button>
                                    <button class="action-btn remove-btn" data-group-id="${group.id}">
                                        <i class="fas fa-trash"></i> 移除
                                    </button>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </div>
            `;

            // 绑定事件处理器
            this.bindDetailEvents(communityId);

        } catch (error) {
            console.error('加载社区详情失败:', error);
            contentElement.innerHTML = `
                <div class="error-state">
                    <i class="fas fa-exclamation-circle"></i>
                    <p>加载失败，请重试</p>
                    <small>${error.message}</small>
                </div>
            `;
        }
    },

    bindEvents: function() {
        const self = this;
        
        // 创建社区的模态框显示时的处理
        document.getElementById('createCommunityBtn')?.addEventListener('click', () => {
            const modal = document.getElementById(self.config.createCommunityModalId);
            modal.style.display = 'block';
            
            // 重置批量创建选项
            const batchCheckbox = modal.querySelector('.batch-checkbox');
            const batchOptions = modal.querySelector('.batch-options');
            if (batchCheckbox) {
                batchCheckbox.checked = false;
            }
            if (batchOptions) {
                batchOptions.style.display = 'none';
            }
        });

        // 使用事件委托来处理批量创建复选框
        document.addEventListener('change', function(e) {
            // 检查是否是批量创建复选框
            if (e.target.matches('.batch-checkbox')) {
                const batchOptions = e.target.closest('.batch-create-section').querySelector('.batch-options');
                if (batchOptions) {
                    batchOptions.style.display = e.target.checked ? 'block' : 'none';
                }
            }

            // 检查是否是递增名称复选框
            if (e.target.matches('.recursive-naming')) {
                const nameInput = document.getElementById(self.config.communityNameInputId);
                if (e.target.checked && nameInput && !nameInput.value.match(/\d+$/)) {
                    nameInput.value = nameInput.value + '1';
                }
            }
        });

        // 创建社区时获取相关值
        document.getElementById(this.config.confirmCreateCommunityId)?.addEventListener('click', () => {
            const modal = document.getElementById(this.config.createCommunityModalId);
            const isBatchCreate = modal.querySelector('.batch-checkbox')?.checked || false;
            const count = isBatchCreate ? parseInt(modal.querySelector('.community-count')?.value || 1) : 1;
            const isRecursiveNaming = modal.querySelector('.recursive-naming')?.checked || false;
            const interval = parseInt(modal.querySelector('.creation-interval')?.value || 1000);

            // 将这些值传递给创建社区的方法
            this.createCommunity({ isBatchCreate, count, isRecursiveNaming, interval });
        });

        // 搜索框
        document.getElementById('searchCommunity')?.addEventListener('input', (e) => {
            self.filterCommunities(e.target.value);
        });

        // 群组搜索
        document.getElementById('groupSearchInput')?.addEventListener('input', (e) => {
            const searchTerm = e.target.value.toLowerCase();
            const groupItems = document.querySelectorAll('#groupList .group-item');
            groupItems.forEach(item => {
                const groupName = item.querySelector('label').textContent.toLowerCase();
                item.style.display = groupName.includes(searchTerm) ? '' : 'none';
            });
        });

        // 关闭所有模态框按钮
        document.querySelectorAll('.modal .close').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.target.closest('.modal').style.display = 'none';
            });
        });

        // 点击模态框外部关闭
        window.addEventListener('click', (e) => {
            if (e.target.classList.contains('modal')) {
                e.target.style.display = 'none';
            }
        });
    },

    loadCommunities: async function() {
        const listElement = document.getElementById('communityList');
        if (!listElement) return;

        try {
            listElement.innerHTML = '<div class="loading">加载中...</div>';
            
            // 获取所有聊天
            const chats = await WPP.chat.list();
            
            // 过滤社区并确保 ID 存在
            const communities = await Promise.all(
                chats.filter(chat => {
                    // 添加更详细的检查和日志
                    if (!chat) {
                        console.log('跳过空聊天');
                        return false;
                    }
                    
                    
                    // 检查是否为社区
                    const isCommunity = chat.isCommunity || chat.isParentGroup;
                    // 检查ID是否有效
                    const hasValidId = chat.id && 
                        typeof chat.id === 'object' && 
                        chat.id.server === 'g.us';
                    
                    return hasValidId && isCommunity;
                }).map(async chat => {
                    try {
                        // 使用 WPP.whatsapp.ChatStore 获取完整的社区信息
                        const communityId = chat.id.user + '@' + chat.id.server;
                        
                        // 获取完整的社区信息
                        const fullInfo = await WPP.chat.get(communityId);
                        
                        // 获取子群组信息
                        let subgroups = [];
                        try {
                            const subgroupsResult = await WPP.community.getSubgroups(communityId);
                            if (Array.isArray(subgroupsResult)) {
                                subgroups = subgroupsResult;
                            }
                        } catch (e) {
                            subgroups = [];
                        }

                        return {
                            ...fullInfo,
                            id: {
                                _serialized: communityId,
                                user: chat.id.user,
                                server: chat.id.server
                            },
                            subgroups,
                            name: fullInfo.name || chat.name || '未命名社区'
                        };
                    } catch (e) {
                        console.warn('获取社区详情失败:', e);
                        // 如果获取详情失败，构造一个基本的社区对象
                        return {
                            id: {
                                _serialized: chat.id.user + '@' + chat.id.server,
                                user: chat.id.user,
                                server: chat.id.server
                            },
                            name: chat.name || '未命名社区',
                            subgroups: []
                        };
                    }
                })
            );

            // 过滤掉无效的社区
            const validCommunities = communities.filter(c => {
                const isValid = c && c.id && c.id._serialized;
                if (!isValid) {
                    console.log('过滤掉无效社区:', c); // 调试日志
                }
                return isValid;
            });


            if (!validCommunities || validCommunities.length === 0) {
                listElement.innerHTML = '<div class="empty-state">暂无社区</div>';
                return;
            }

            this.communities = validCommunities;
            this.renderCommunityList();

        } catch (error) {
            console.error('加载社区列表失败:', error);
            console.error('错误堆栈:', error.stack); // 添加错误堆栈信息
            listElement.innerHTML = '<div class="empty-state">加载失败，请重试</div>';
            WA_JS_Panel.showToast('加载社区列表失败');
        }
    },

    filterCommunities: function(searchTerm) {
        if (!this.communities) return;
        
        const filtered = searchTerm ? 
            this.communities.filter(community => 
                community.name.toLowerCase().includes(searchTerm.toLowerCase())
            ) : this.communities;

        const listElement = document.getElementById('communityList');
        if (!listElement) return;

        if (filtered.length === 0) {
            listElement.innerHTML = `
                <div class="empty-state">未找到匹配的社区</div>
            `;
            return;
        }

        listElement.innerHTML = filtered.map(community => `
            <div class="community-item" data-id="${community.id._serialized}">
                <div class="community-name">${community.name}</div>
                <div class="community-info">
                    ${community.subgroups?.length || 0} 个子群组
                </div>
            </div>
        `).join('');

        // 重新绑定点击事件
        const self = this;
        listElement.querySelectorAll('.community-item').forEach(item => {
            item.addEventListener('click', function() {
                self.showCommunityDetail(this.dataset.id);
            });
        });
    },

    createCommunity: async function(options = {}) {
        const { isBatchCreate = false, count = 1, isRecursiveNaming = false, interval = 1000 } = options;
        const nameInput = document.getElementById(this.config.communityNameInputId);
        const descInput = document.getElementById(this.config.communityDescriptionInputId);

        if (!nameInput?.value.trim()) {
            WA_JS_Panel.showToast('请输入社区名称');
            return;
        }

        let baseGroupName = nameInput.value;
        let startNumber = 1;

        if (isRecursiveNaming) {
            const match = nameInput.value.match(/(\d+)$/);
            if (match) {
                baseGroupName = nameInput.value.slice(0, match.index);
                startNumber = parseInt(match[1]);
            }
        }

        let successCount = 0;
        let failCount = 0;
    
        for (let i = 0; i < count; i++) {
            const currentName = isRecursiveNaming ? `${baseGroupName}${startNumber + i}` : nameInput.value;

            try {
                const community = await WPP.community.create(
                    currentName,
                    descInput?.value || '',
                    [] // 这里可以添加选定的群组
                );
                successCount++;
                console.log(`社区创建成功: ${currentName}`, community);
            } catch (error) {
                console.error(`社区创建失败: ${currentName}`, error);
                failCount++;
            }

            if (i < count - 1) {
                await new Promise(resolve => setTimeout(resolve, interval));
            }
        }
    
        document.getElementById(this.config.createCommunityModalId).style.display = 'none';
        this.loadCommunities();
        WA_JS_Panel.showToast(`社区创建完成: ${successCount}个成功, ${failCount}个失败`);
    },

    showGroupSelector: function(communityId) {
        // 创建并显示群组选择器模态框
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>选择群组</h3>
                    <span class="close">&times;</span>
                </div>
                <div class="modal-body">
                    <div class="search-bar">
                        <input type="text" placeholder="搜索群组..." id="groupSelectorSearch">
                    </div>
                    <div id="groupSelectorList" class="group-list">
                        <div class="loading">加载中...</div>
                    </div>
                    <button class="confirm-btn" id="confirmGroupSelection" data-community-id="${communityId}">
                        确认添加
                    </button>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        modal.style.display = 'block';

        // 加载群组列表
        this.loadAvailableGroups(communityId);

        // 绑定事件
        this.bindGroupSelectorEvents(modal);
    },

    loadAvailableGroups: async function(communityId) {
        const listElement = document.getElementById('groupSelectorList');
        if (!listElement) return;

        try {
            const allGroups = await WPP.chat.list({ onlyGroups: true });
            const currentSubgroups = await WPP.community.getSubgroups(communityId);
            
            // 过滤掉已经是子群组的群
            const availableGroups = allGroups.filter(group => 
                !currentSubgroups.some(subgroup => subgroup.id === group.id._serialized)
            );

            this.renderAvailableGroups(availableGroups);
        } catch (error) {
            console.error('加载群组列表失败:', error);
            listElement.innerHTML = '<div class="empty-state">加载失败，请重试</div>';
        }
    },

    renderAvailableGroups: function(groups) {
        const listElement = document.getElementById('groupSelectorList');
        if (!listElement) return;

        if (groups.length === 0) {
            listElement.innerHTML = '<div class="empty-state">没有可添加的群组</div>';
            return;
        }

        listElement.innerHTML = groups.map(group => `
            <div class="group-item">
                <label class="group-checkbox">
                    <input type="checkbox" value="${group.id._serialized}">
                    <span>${group.name || '未命名群组'}</span>
                </label>
            </div>
        `).join('');
    },

    bindGroupSelectorEvents: function(modal) {
        const self = this;

        // 关闭按钮
        modal.querySelector('.close').addEventListener('click', () => {
            modal.remove();
        });

        // 搜索框
        const searchInput = modal.querySelector('#groupSelectorSearch');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                self.filterGroupSelector(e.target.value);
            });
        }

        // 确认按钮
        const confirmBtn = modal.querySelector('#confirmGroupSelection');
        if (confirmBtn) {
            confirmBtn.addEventListener('click', async () => {
                const communityId = confirmBtn.dataset.communityId;
                await self.handleGroupSelection(modal, communityId);
            });
        }
    },

    filterGroupSelector: function(searchTerm) {
        const items = document.querySelectorAll('#groupSelectorList .group-item');
        items.forEach(item => {
            const name = item.querySelector('span').textContent.toLowerCase();
            item.style.display = name.includes(searchTerm.toLowerCase()) ? '' : 'none';
        });
    },

    async handleGroupSelection(modal, communityId) {
        const selectedGroups = Array.from(modal.querySelectorAll('#groupSelectorList input:checked'))
            .map(input => input.value);

        if (selectedGroups.length === 0) {
            WA_JS_Panel.showToast('请选择要添加的群组');
            return;
        }

        try {
            await WPP.community.addSubgroups(communityId, selectedGroups);
            this.showCommunityDetail(communityId); // 刷新社区详情
            modal.remove();
            WA_JS_Panel.showToast('添加群组成功');
        } catch (error) {
            console.error('添加群组失败:', error);
            WA_JS_Panel.showToast('添加群组失败: ' + error.message);
        }
    },

    removeSubgroup: async function(communityId, groupId) {
        if (!confirm('确定要移除该子群组吗？')) return;

        try {
            await WPP.community.removeSubgroups(communityId, [groupId]);
            this.showCommunityDetail(communityId); // 刷新社区详情
            WA_JS_Panel.showToast('移除群组成功');
        } catch (error) {
            console.error('移除群组失败:', error);
            WA_JS_Panel.showToast('移除群组失败: ' + error.message);
        }
    },

    showAdminManager: async function(communityId) {
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>管理员设置</h3>
                    <span class="close">&times;</span>
                </div>
                <div class="modal-body">
                    <input type="text" id="memberSearchInput" placeholder="搜索成员..." class="search-input">
                    <div id="membersList" class="member-list">
                        <div class="loading">加载中...</div>
                    </div>
                </div>
            </div>
        `;

        document.body.appendChild(modal);
        modal.style.display = 'block';

        try {
            const participants = await WPP.community.getParticipants(communityId);
            this.renderParticipants(participants, modal);
        } catch (error) {
            console.error('加载成员列表失败:', error);
            modal.querySelector('#membersList').innerHTML = '<div class="empty-state">加载失败，请重试</div>';
        }

        // 绑定关闭事件
        modal.querySelector('.close').addEventListener('click', () => modal.remove());
    },

    renderParticipants: function(participants, modal) {
        const listElement = modal.querySelector('#membersList');
        if (!listElement) return;
    
        if (participants.length === 0) {
            listElement.innerHTML = '<div class="empty-state">暂无成员</div>';
            return;
        }
    
        listElement.innerHTML = `
            <div class="members-grid">
                ${participants.map(participant => `
                    <div class="member-item ${participant.isAdmin ? 'is-admin' : ''}" data-id="${participant.id}">
                        <div class="member-info">
                            <span class="member-name">${participant.name || participant.id}</span>
                            <span class="member-status">${participant.isAdmin ? '管理员' : '成员'}</span>
                        </div>
                        <div class="member-actions">
                            ${participant.isAdmin ? 
                                `<button class="action-btn" data-action="demote">取消管理员</button>` :
                                `<button class="action-btn" data-action="promote">设为管理员</button>`
                            }
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
    
        // 绑定管理员操作事件
        const communityId = participants[0].communityId;
        listElement.querySelectorAll('.action-btn').forEach(btn => {
            btn.addEventListener('click', async function() {
                const memberId = this.closest('.member-item').dataset.id;
                const action = this.dataset.action;
                
                try {
                    if (action === 'promote') {
                        await WPP.community.promoteParticipants(communityId, [memberId]);
                    } else {
                        await WPP.community.demoteParticipants(communityId, [memberId]);
                    }
                    // 刷新成员列表
                    const updatedParticipants = await WPP.community.getParticipants(communityId);
                    self.renderParticipants(updatedParticipants, modal);
                } catch (error) {
                    WA_JS_Panel.showToast(`${action === 'promote' ? '设置' : '取消'}管理员失败: ${error.message}`);
                }
            });
        });
    },

    deactivateCommunity: async function(communityId) {
        if (!confirm('确定要停用该社区吗？此操作不可逆')) return;
    
        try {
            await WPP.community.deactivate(communityId);
            // 从当前列表中移除该社区
            this.communities = this.communities.filter(community => 
                community.id._serialized !== communityId
            );
            this.renderCommunityList();
            WA_JS_Panel.showToast('社区已停用');
            document.getElementById(this.config.communityDetailModalId).style.display = 'none';
        } catch (error) {
            console.error('停用社区失败:', error);
            WA_JS_Panel.showToast('停用社区失败: ' + error.message);
        }
    },

    showGroupDetails: async function(groupId) {
        try {
            const group = await WPP.chat.get(groupId);
            const participants = await WPP.group.getParticipants(groupId);
            
            const modal = document.createElement('div');
            modal.className = 'modal';
            modal.innerHTML = `
                <div class="modal-content">
                    <div class="modal-header">
                        <h3>${group.name || '群组详情'}</h3>
                        <span class="close">&times;</span>
                    </div>
                    <div class="modal-body">
                        <div class="group-info">
                            <p><strong>创建时间:</strong> ${new Date(group.creation * 1000).toLocaleString()}</p>
                            <p><strong>成员数量:</strong> ${participants.length}</p>
                            <p><strong>群组ID:</strong> ${group.id._serialized}</p>
                        </div>
                        <div class="participants-list">
                            <h4>群组成员</h4>
                            ${participants.map(p => `
                                <div class="participant-item">
                                    <span class="participant-name">${p.name || p.id.user}</span>
                                    ${p.isAdmin ? '<span class="admin-badge">管理员</span>' : ''}
                                </div>
                            `).join('')}
                        </div>
                    </div>
                </div>
            `;

            document.body.appendChild(modal);
            modal.style.display = 'block';

            // 绑定关闭事件
            modal.querySelector('.close').addEventListener('click', () => {
                modal.remove();
            });
        } catch (error) {
            console.error('加载群组详情失败:', error);
            WA_JS_Panel.showToast('加载群组详情失败');
        }
    },

    bindDetailEvents: function(communityId) {
        // 添加子群组按钮
        document.getElementById('addSubgroupBtn')?.addEventListener('click', () => {
            this.showGroupSelector(communityId);
        });

        // 管理员设置按钮
        document.getElementById('adminSettingsBtn')?.addEventListener('click', () => {
            this.showAdminManager(communityId);
        });

        // 停用社区按钮
        document.getElementById('deactivateBtn')?.addEventListener('click', () => {
            this.deactivateCommunity(communityId);
        });

        // 查看群组详情按钮
        document.querySelectorAll('.view-details').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.stopPropagation();
                const groupId = btn.dataset.groupId;
                this.showGroupDetails(groupId);
            });
        });

        // 移除群组按钮
        document.querySelectorAll('.remove-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                e.stopPropagation();
                const groupId = btn.dataset.groupId;
                if (confirm('确定要移除该群组吗？')) {
                    try {
                        await WPP.community.removeSubgroups(communityId, [groupId]);
                        WA_JS_Panel.showToast('群组已移除');
                        this.showCommunityDetail(communityId); // 刷新详情
                    } catch (error) {
                        console.error('移除群组失败:', error);
                        WA_JS_Panel.showToast('移除群组失败');
                    }
                }
            });
        });
    }
};

// 暴露给全局使用
window.CommunityFunctions = CommunityFunctions;