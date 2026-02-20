// Contact Functions module
const ContactFunctions = {
    config: {
        contactSearchInputId: 'contactSearchInput',
    },
    init: async function() {
        console.log('Initializing ContactFunctions...');
        
        // 获取IDBHelper引用，如果需要的话
        this.IDBHelper = window.IDBHelper || null;
        
        const htmlContent = `
            <div id="contactFunctions">
                <h4>聊天列表功能</h4>
                <input type="text" id="${this.config.contactSearchInputId}" placeholder="搜索...">
                <div id="chatListSelector">
                    <button id="allChats">所有列表</button>
                    <button id="userChats">用户列表</button>
                    <button id="groupChats">群组列表</button>
                    <button id="communityChats">社区列表</button>
                    <button id="addressBook">通讯录</button>
                    <button id="labeledChats">label列表</button>
                </div>
                <div id="chatListContainer">
                    <table id="chatList">
                        <thead>
                            <tr id="tableHeader">
                                <th><input type="checkbox" id="selectAll"></th>
                                <th class="sortable" data-sort="name">名称 ▼</th>
                                <th>手机号码/ID</th>
                                <th class="sortable" data-sort="labels">标签 ▼</th>
                                <th id="typeHeader" class="sortable" data-sort="type">类型 ▼</th>
                                <th>状态</th>
                                <th>其他信息</th>
                                <th id="operationHeader">操作</th>
                                <th>标记</th>
                            </tr>
                        </thead>
                        <tbody></tbody>
                    </table>
                </div>
                <button id="copySelectedChats">复制选中ID</button>
                <button id="markSelectedChats" style="display: none;">标记选中ID</button>
            </div>
            <div id="groupDetails" style="display: none;">
                <button id="backToList">返回列表</button>
                <h4>群组详情</h4>
                <div id="groupInfo"></div>
                <table id="groupMemberList">
                    <thead>
                        <tr>
                            <th>昵称</th>
                            <th>手机号</th>
                            <th>管理员</th>
                            <th>商业号</th>
                            <th>在通讯录</th>
                        </tr>
                    </thead>
                    <tbody></tbody>
                </table>
            </div>
            <div id="groupDetailsModal" class="modal">
                <div class="modal-content">
                    <span class="close">&times;</span>
                    <h4>群组详情</h4>
                    <div id="groupInfo"></div>             
                    <div class="members-section">
                        <h3>当前成员 <span id="currentMembersCount"></span></h3>
                        <div class="search-container">
                            <input type="text" id="memberSearchInput" placeholder="搜索成员...">
                            <i class="search-icon">🔍</i>
                        </div>
                        <div class="table-container">
                            <table id="groupMemberList">
                                <thead>
                                    <tr>
                                        <th><input type="checkbox" id="selectAllCurrent"></th>
                                        <th>昵称</th>
                                        <th>完整ID</th>
                                        <th>状态</th>
                                        <th>身份</th>
                                    </tr>
                                </thead>
                                <tbody></tbody>
                            </table>
                        </div>
                    </div>
                    <div class="past-members-section">
                        <h3>过去成员 <span id="pastMembersCount"></span> <button id="togglePastMembers">显示</button></h3>
                        <div class="table-container" style="display: none;">
                            <table id="pastMemberList">
                                <thead>
                                    <tr>
                                        <th><input type="checkbox" id="selectAllPast"></th>
                                        <th>昵称</th>
                                        <th>完整ID</th>
                                        <th>状态</th>
                                        <th>离开时间</th>
                                        <th>离开原因</th>
                                    </tr>
                                </thead>
                                <tbody></tbody>
                            </table>
                        </div>
                    </div>
                    <button id="exportGroupMembers">导出成员数据</button>
                    <button id="copySelectedIds">复制选中ID</button>
                </div>
            </div>
        `;
        
        if (window.WA_JS_Panel && typeof window.WA_JS_Panel.addFunctionToPanel === 'function') {
            WA_JS_Panel.addFunctionToPanel('contact', htmlContent);
            this.addStyles();
            this.bindEvents();
            this.initContactLookup();
            this.initializeSearch();
            // 新增：初始化idTagsList管理区域
            this.initIdTagsListManager();
            // 新增：监听来自聊天功能的标签更新广播，实时刷新标签区
            try {
                window.addEventListener('wa:idTags-updated', (e) => {
                    // 若有 ChatFunctions 提供 loadIdTags，则刷新标签列表显示
                    if (e && e.detail && e.detail.tags) {
                        this.renderIdTagsList && this.renderIdTagsList();
                    } else {
                        this.renderIdTagsList && this.renderIdTagsList();
                    }
                });
            } catch (err) {
                console.warn('绑定 idTags 更新事件失败:', err);
            }
            console.log('ContactFunctions initialization complete');
            return true;
        } else {
            console.log('WA_JS_Panel not available, initialization incomplete');
            return false;
        }
    },

    addStyles: function() {
        const styleId = 'contactFunctions-styles';
        if (document.getElementById(styleId)) {
            return; // 样式已经添加，避免重复
        }
        
        // 创建style元素
        const style = document.createElement('style');
        style.id = styleId;
        
        // 基础样式
        style.textContent = `
            :root {
                --wa-panel-background: #ffffff;
                --wa-panel-background-deep: #f5f5f5;
                --wa-panel-hover-background: #ebebeb;
                --wa-panel-selected-background: #e2f7eb;
                --wa-panel-text-primary: #1a1a1a;
                --wa-panel-text-secondary: #666666;
                --wa-panel-accent-color: #25D366;
                --wa-panel-button-hover: #128C7E;
                --wa-panel-button-text: white;
                --wa-panel-danger-color: #FF3B30;
                --wa-panel-border-color: #ddd;
                --wa-panel-scrollbar-thumb: #c1c1c1;
                --wa-panel-scrollbar-track: #f1f1f1;
                --wa-panel-modal-background: #ffffff;
                --wa-panel-table-border: #ccc;
                --wa-panel-input-background: #ffffff;
                --wa-panel-input-text: #1a1a1a;
            }
            
            body[data-panel-theme="dark"] {
                --wa-panel-background: #111b21;
                --wa-panel-background-deep: #202c33;
                --wa-panel-hover-background: #2a3942;
                --wa-panel-selected-background: #293F35;
                --wa-panel-text-primary: #e9edef;
                --wa-panel-text-secondary: #8696a0;
                --wa-panel-accent-color: #00a884;
                --wa-panel-button-hover: #008069;
                --wa-panel-button-text: #e9edef;
                --wa-panel-danger-color: #f15c6d;
                --wa-panel-border-color: #374045;
                --wa-panel-scrollbar-thumb: #435058;
                --wa-panel-scrollbar-track: #202c33;
                --wa-panel-modal-background: #2a3942;
                --wa-panel-table-border: #374045;
                --wa-panel-input-background: #2a3942;
                --wa-panel-input-text: #e9edef;
            }
            
            #contactFunctions, #groupDetails {
                font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                background-color: var(--wa-panel-background);
                border-radius: 12px;
                box-shadow: 0 4px 20px rgba(0, 0, 0, 0.1);
                padding: 20px;
                margin-bottom: 20px;
                color: var(--wa-panel-text-primary);
            }

            #contactFunctions h4, #groupDetails h4 {
                color: var(--wa-panel-accent-color);
                margin-bottom: 10px;
                font-size: 18px;
            }

            #chatListSelector {
                display: flex;
                flex-wrap: wrap;
                justify-content: center;
                margin-bottom: 15px;
            }

            #contactFunctions button, #groupDetails button {
                color: var(--wa-panel-button-text);
                border: none;
                padding: 6px 12px;
                margin: 4px;
                border-radius: 20px;
                cursor: pointer;
                transition: background-color 0.3s ease, transform 0.1s ease;
                font-size: 12px;
                font-weight: 500;
            }

            #contactFunctions button:hover, #groupDetails button:hover {
                background-color: var(--wa-panel-button-hover);
            }

            #contactFunctions button:active, #groupDetails button:active {
                transform: scale(0.95);
                background-color: var(--wa-panel-button-active);
            }

            .search-container {
                position: relative;
                margin-bottom: 15px;
                width: 100%;
            }

            #${this.config.contactSearchInputId} {
                width: calc(100% - 40px);
                padding: 8px 10px;
                padding-left: 40px;
                border: 1px solid var(--wa-panel-border-color);
                border-radius: 20px;
                font-size: 14px;
                transition: all 0.3s ease;
                box-shadow: 0 2px 5px rgba(0,0,0,0.1);
                background-color: var(--wa-panel-input-background);
                color: var(--wa-panel-input-text);
            }

            #${this.config.contactSearchInputId}:focus {
                outline: none;
                border-color: var(--wa-panel-accent-color);
                box-shadow: 0 0 0 2px rgba(37, 211, 102, 0.3);
            }

            #memberSearchInput {
                width: 90%;
                padding: 6px 20px 6px 65px;
                border: 2px solid var(--wa-panel-accent-color);
                border-radius: 25px;
                font-size: 16px;
                transition: all 0.3s ease;
                box-shadow: 0 2px 10px rgba(0,0,0,0.1);
                background-color: var(--wa-panel-input-background);
                color: var(--wa-panel-input-text);
            }

            #memberSearchInput:focus {
                outline: none;
                box-shadow: 0 0 0 3px rgba(37, 211, 102, 0.3);
            }

            .search-icon {
                position: absolute;
                left: 15px;
                top: 50%;
                transform: translateY(-50%);
                color: var(--wa-panel-accent-color);
                font-size: 20px;
            }

            #chatListContainer {
                margin-top: 20px;
                user-select: text;
                -webkit-user-select: text;
                -moz-user-select: text;
                -ms-user-select: text;                
                background-color: var(--wa-panel-background);
            }

            #chatListContainer, #groupDetails {
                max-height: 45vh;
                overflow-y: auto;
                margin-top: 15px;
                scrollbar-width: thin;
                scrollbar-color: var(--wa-panel-accent-color) var(--wa-panel-scrollbar-track);
            }

            #chatListContainer::-webkit-scrollbar, #groupDetails::-webkit-scrollbar {
                width: 6px;
            }

            #chatListContainer::-webkit-scrollbar-thumb, #groupDetails::-webkit-scrollbar-thumb {
                background-color: var(--wa-panel-scrollbar-thumb);
                border-radius: 3px;
            }

            #chatListContainer::-webkit-scrollbar-track, #groupDetails::-webkit-scrollbar-track {
                background-color: var(--wa-panel-scrollbar-track);
            }

            #chatList, #groupMemberList, #pastMemberList {
                width: 100%;
                border-collapse: collapse;
                font-size: 13px;
                background-color: var(--wa-panel-background-deep);
                color: var(--wa-panel-text-primary);
                border: 1px solid var(--wa-panel-table-border);
            }

            #chatList th, #chatList td, #groupMemberList th, #groupMemberList td, #pastMemberList th, #pastMemberList td {
                padding: 2px;
                border: 1px solid var(--wa-panel-table-border);
                user-select: text;
                -webkit-user-select: text;
                -moz-user-select: text;
                -ms-user-select: text;                
            }
            
            /* 强制显示所有表格边框 */
            #chatList th, #chatList td {
                border: 1px solid var(--wa-panel-table-border) !important;
            }

            #chatList th, #groupMemberList th, #pastMemberList th {
                background-color: var(--wa-panel-background-deep);
                position: sticky;
                top: -1px;
                z-index: 10;
                font-weight: 600;
                color: var(--wa-panel-accent-color);
                user-select: none;
                -webkit-user-select: none;
                -moz-user-select: none;
                -ms-user-select: none;                
            }

            #chatList th.sortable:hover {
                background-color: var(--wa-panel-hover-background);
                cursor: pointer;
            }

            #chatList tr, #groupMemberList tr {
                background-color: var(--wa-panel-background-deep);
                transition: background-color 0.3s ease;
            }

            #chatList tr:hover, #groupMemberList tr:hover, #pastMemberList tr:hover {
                background-color: var(--wa-panel-hover-background);
            }

            #groupMemberList .admin-row {
                background-color: var(--wa-panel-selected-background) !important;
                font-weight: bold;
            }

            #groupMemberList .admin-row td:last-child {
                color: var(--wa-panel-accent-color);
            }

            #groupMemberList tr:nth-child(even):not(.admin-row), #pastMemberList tr:nth-child(even) {
                background-color: var(--wa-panel-background);
            }

            /* 限制状态列的宽度 */
            #groupMemberList td:nth-child(4), #pastMemberList td:nth-child(4) {
                max-width: 150px;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .group-action-buttons {
                margin-top: 15px;
                text-align: right;
            }
            .group-action-buttons button {
                margin-left: 10px;
                padding: 5px 10px;
                background-color: var(--wa-panel-accent-color);
                color: var(--wa-panel-button-text);
                border: none;
                border-radius: 4px;
                cursor: pointer;
            }
            .group-action-buttons button:hover {
                background-color: var(--wa-panel-button-hover);
            }

            .icon {
                display: inline-block;
                width: 16px;
                height: 16px;
                margin-right: 5px;
                vertical-align: middle;
            }
            .icon-check {
                color: var(--wa-panel-accent-color);
            }
            .icon-cross {
                color: var(--wa-panel-danger-color);
            }
            #groupDetailsModal {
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
            #groupDetailsModal .modal-content {

                margin: 5% auto;
                padding: 20px;
                border: 1px solid var(--wa-panel-border-color);
                width: 80%;
                max-width: 80%;
                border-radius: 12px;
                box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
                max-height: 80vh;
                overflow-y: auto;
                color: var(--wa-panel-text-primary);
            }
            #groupDetailsModal h2 {
                color: var(--wa-panel-accent-color);
                margin-bottom: 16px;
            }
            #groupDetailsModal .group-info {
                background-color: var(--wa-panel-background-deep);
                border-radius: 8px;
                padding: 16px;
                margin-bottom: 24px;
            }
            #groupDetailsModal .members-section,
            #groupDetailsModal .past-members-section {
                background-color: var(--wa-panel-background-deep);
                border-radius: 8px;
                padding: 16px;
                margin-bottom: 24px;
            }
            #groupDetailsModal .table-container {
                max-height: 300px;
                overflow-y: auto;
            }
            #groupDetailsModal table {
                width: 100%;
                border-collapse: collapse;
            }
            #groupDetailsModal th,
            #groupDetailsModal td {
                text-align: left;
                padding: 12px;
                border-bottom: 1px solid var(--wa-panel-border-color);
            }
            
            /* 修复chatListContainer在深色模式下的样式 */
            body[data-panel-theme="dark"] #chatListContainer {
                background-color: var(--wa-panel-background);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #chatList {
                background-color: var(--wa-panel-background-deep);
                color: var(--wa-panel-text-primary);
                border: 1px solid var(--wa-panel-table-border);
            }
            
            body[data-panel-theme="dark"] #chatList th {
                background-color: var(--wa-panel-background);
                color: var(--wa-panel-text-primary);
                border: 1px solid var(--wa-panel-table-border);
            }
            
            body[data-panel-theme="dark"] #chatList td {
                border: 1px solid var(--wa-panel-table-border);
            }
            
            body[data-panel-theme="dark"] #chatList tr {
                background-color: var(--wa-panel-background-deep);
            }
            
            body[data-panel-theme="dark"] #chatList tr:hover {
                background-color: var(--wa-panel-hover-background);
            }
            
            body[data-panel-theme="dark"] #chatList th.sortable:hover {
                background-color: var(--wa-panel-hover-background);
            }
            /* 增大复选框尺寸 */
            #chatList input[type="checkbox"] {
                width: 20px;
                height: 20px;
                accent-color: var(--wa-panel-accent-color, #25D366);
                cursor: pointer;
            }
            #chatList td.checkbox-cell {
                cursor: pointer;
                background: transparent;
            }
            #chatList td.checkbox-cell:hover {
                background: #f0f0f0;
            }
            /* 头像样式 */
            #chatList td.avatar-cell img {
                width: 50px;
                height: 50px;
                border-radius: 10%;
                object-fit: cover;
                display: block;
            }
            /* 群详情头像布局与样式 */
            #groupDetailsModal .group-info-header {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 16px;
            }
            #groupDetailsModal .group-avatar-large {
                width: 120px;
                height: 120px;
                border-radius: 10%;
                object-fit: cover;
                border: 2px solid var(--wa-panel-border-color);
                flex: 0 0 auto;
            }
        `;
        
        // 添加深色模式样式
        // 添加我们的样式节点到 document 中
        document.head.appendChild(style);
        
        // 创建动态暗黑模式样式
        const darkStyle = document.createElement('style');
        darkStyle.id = 'contact-functions-dark-style';
        darkStyle.textContent = `
            body[data-panel-theme="dark"] #contactSearchWrapper {
                background-color: var(--wa-panel-background);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #contactFunctions button {
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #contactFunctions button:hover {
                background-color: var(--wa-panel-button-hover);
            }
            
            body[data-panel-theme="dark"] #contactFunctions input[type="text"] {
                background-color: var(--wa-panel-input-background);
                color: var(--wa-panel-input-text);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #contactFunctions #chatListSelector {
                background-color: var(--wa-panel-background);
            }
            
            body[data-panel-theme="dark"] #contactFunctions label {
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] .modal-content {
                background-color: var(--wa-panel-modal-background);
                color: var(--wa-panel-text-primary);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] .close {
                color: var(--wa-panel-text-secondary);
            }
            
            body[data-panel-theme="dark"] .close:hover {
                color: var(--wa-panel-text-primary);
            }
            
            /* 群组详情样式 */
            body[data-panel-theme="dark"] #groupDetails,
            body[data-panel-theme="dark"] #groupDetailsModal {
                background-color: var(--wa-panel-background);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #groupDetailsModal h4,
            body[data-panel-theme="dark"] #groupDetails h4 {
                color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] #groupDetailsModal .modal-content,
            body[data-panel-theme="dark"] .group-management-modal-content {
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #groupDetailsModal th,
            body[data-panel-theme="dark"] #groupDetails th {
                background-color: var(--wa-panel-background);
                color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] #groupMemberList tr,
            body[data-panel-theme="dark"] #pastMemberList tr {
                background-color: var(--wa-panel-background-deep);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #groupMemberList tr:hover,
            body[data-panel-theme="dark"] #pastMemberList tr:hover {
                background-color: var(--wa-panel-hover-background);
            }
            
            body[data-panel-theme="dark"] .members-section, 
            body[data-panel-theme="dark"] .past-members-section {
                background-color: var(--wa-panel-background-deep);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #togglePastMembers {
                background-color: var(--wa-panel-accent-color);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #togglePastMembers:hover {
                background-color: var(--wa-panel-button-hover);
            }
            
            /* 标记ID功能样式 */
            body[data-panel-theme="dark"] .mark-menu {
                background-color: var(--wa-panel-modal-background);
                border-color: var(--wa-panel-border-color);
                color: var(--wa-panel-text-primary);
                box-shadow: 0 4px 12px rgba(0,0,0,0.3);
            }
            
            body[data-panel-theme="dark"] .mark-menu select {
                background-color: var(--wa-panel-input-background);
                color: var(--wa-panel-input-text);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] .mark-menu select:hover {
                background-color: var(--wa-panel-hover-background);
            }
            
            body[data-panel-theme="dark"] .markButton {
                background-color: var(--wa-panel-accent-color);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] .markButton:hover {
                background-color: var(--wa-panel-button-hover);
            }
            
            /* 群组设置相关样式 */
            body[data-panel-theme="dark"] .group-management-modal {
                background-color: rgba(0, 0, 0, 0.7);
            }
            
            body[data-panel-theme="dark"] .group-management-modal-content h2 {
                color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] .group-management-modal-content h2 span {
                color: var(--wa-panel-text-secondary);
            }
            
            body[data-panel-theme="dark"] .group-settings-tabs {
                background-color: var(--wa-panel-background);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] .tab-button {
                color: var(--wa-panel-text-primary);
                background-color: transparent;
            }
            
            body[data-panel-theme="dark"] .tab-button.active {
                background-color: var(--wa-panel-accent-color);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] .tab-content {
                background-color: var(--wa-panel-background-deep);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] .input-group label, 
            body[data-panel-theme="dark"] .checkbox-group label {
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] #groupSubject, 
            body[data-panel-theme="dark"] #groupDescription, 
            body[data-panel-theme="dark"] #tempMessagesDuration, 
            body[data-panel-theme="dark"] #inviteLinkInput {
                background-color: var(--wa-panel-input-background);
                color: var(--wa-panel-input-text);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] #groupSubject:focus, 
            body[data-panel-theme="dark"] #groupDescription:focus, 
            body[data-panel-theme="dark"] #tempMessagesDuration:focus, 
            body[data-panel-theme="dark"] #inviteLinkInput:focus {
                border-color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] .primary-button {
                background-color: var(--wa-panel-accent-color);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] .primary-button:hover {
                background-color: var(--wa-panel-button-hover);
            }
            
            body[data-panel-theme="dark"] .secondary-button {
                background-color: var(--wa-panel-background);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] .secondary-button:hover {
                background-color: var(--wa-panel-hover-background);
            }
            
            body[data-panel-theme="dark"] .file-upload-button {
                background-color: var(--wa-panel-accent-color);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] .file-upload-button:hover {
                background-color: var(--wa-panel-button-hover);
            }
            
            body[data-panel-theme="dark"] #avatarPreview img {
                border-color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] .close-button {
                color: var(--wa-panel-text-secondary);
            }
            
            body[data-panel-theme="dark"] .close-button:hover {
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] .group-requests {
                background-color: var(--wa-panel-background);
                border-color: var(--wa-panel-border-color);
            }
            
            body[data-panel-theme="dark"] .group-requests h3 {
                color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] input[type="checkbox"] {
                border-color: var(--wa-panel-accent-color);
                background-color: var(--wa-panel-background);
            }
            
            body[data-panel-theme="dark"] input[type="checkbox"]:checked {
                background-color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] .modern-button {
                background-color: var(--wa-panel-accent-color);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] .modern-button:hover {
                background-color: var(--wa-panel-button-hover);
            }
            
            body[data-panel-theme="dark"] .modern-modal {
                background-color: rgba(0, 0, 0, 0.7);
            }
            
            body[data-panel-theme="dark"] .file-input-label {
                background-color: var(--wa-panel-background);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] .file-input-label:hover {
                background-color: var(--wa-panel-hover-background);
            }
            
            body[data-panel-theme="dark"] #lookupResults th {
                background-color: var(--wa-panel-background);
                color: var(--wa-panel-accent-color);
            }
            
            body[data-panel-theme="dark"] .contact-filter-btn {
                background-color: var(--wa-panel-background);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] .contact-filter-btn.active {
                background-color: var(--wa-panel-accent-color);
                color: var(--wa-panel-text-primary);
            }
            
            body[data-panel-theme="dark"] .contact-filter-buttons {
                background-color: var(--wa-panel-background);
            }
            
            body[data-panel-theme="dark"] ::selection {
                background-color: var(--wa-panel-accent-color);
                color: var(--wa-panel-text-primary);
            }
        `;
        document.head.appendChild(darkStyle);
        
        // 添加标记菜单的基本样式（非暗色主题样式）
        const markMenuStyle = document.createElement('style');
        markMenuStyle.id = 'mark-menu-style';
        markMenuStyle.textContent = `
            .mark-menu {
                position: absolute;
                padding: 10px;
                background-color: #fff;
                border: 1px solid #ddd;
                border-radius: 8px;
                box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
                z-index: 10000;
                display: flex;
                flex-direction: column;
                gap: 8px;
                min-width: 200px;
            }
            
            .mark-menu select {
                padding: 8px;
                border-radius: 5px;
                border: 1px solid #ddd;
                background-color: #f5f5f5;
                cursor: pointer;
                font-size: 14px;
                width: 100%;
            }
            
            .mark-menu select:hover {
                background-color: #eaeaea;
            }
            
            .markButton {
                padding: 8px 12px;
                background-color: #25D366;
                color: white;
                border: none;
                border-radius: 5px;
                cursor: pointer;
                font-size: 14px;
            }
            
            .markButton:hover {
                background-color: #128C7E;
            }
            
            /* 群组设置基本样式 */
            .group-management-modal {
                position: fixed;
                top: 0;
                left: 0;
                width: 100%;
                height: 100%;
                background-color: rgba(0, 0, 0, 0.5);
                display: flex;
                justify-content: center;
                align-items: center;
                z-index: 10000;
            }
            
            .group-management-modal-content {
                background-color: white;
                padding: 30px;
                border-radius: 10px;
                box-shadow: 0 4px 20px rgba(0, 0, 0, 0.15);
                width: 90%;
                max-width: 500px;
                position: relative;
            }
            
            .group-settings-tabs {
                display: flex;
                flex-wrap: wrap;
                gap: 5px;
                margin-bottom: 15px;
                background-color: #f5f5f5;
                padding: 10px;
                border-radius: 8px;
            }
            
            .tab-button {
                padding: 8px 15px;
                border: none;
                border-radius: 5px;
                cursor: pointer;
                background-color: transparent;
                color: #333;
            }
            
            .tab-button.active {
                background-color: #25D366;
                color: white;
            }
            
            .tab-content {
                background-color: #f9f9f9;
                padding: 15px;
                border-radius: 8px;
                margin-bottom: 15px;
            }
            
            .input-group, .checkbox-group {
                margin-bottom: 15px;
            }
            
            .input-group label, .checkbox-group label {
                display: block;
                margin-bottom: 5px;
                font-weight: bold;
                color: #333;
            }
            
            .primary-button, .secondary-button, .file-upload-button {
                padding: 10px 15px;
                border: none;
                border-radius: 5px;
                cursor: pointer;
                font-size: 14px;
                transition: background-color 0.3s;
            }
            
            .primary-button {
                background-color: #25D366;
                color: white;
            }
            
            .primary-button:hover {
                background-color: #128C7E;
            }
            
            .secondary-button {
                background-color: #f1f1f1;
                color: #333;
                margin-left: 8px;
            }
            
            .secondary-button:hover {
                background-color: #ddd;
            }
        `;
        document.head.appendChild(markMenuStyle);

        // 新增：联系人检索模态基础样式（亮色/通用）
        if (!document.getElementById('contact-lookup-style')) {
            const lookupStyle = document.createElement('style');
            lookupStyle.id = 'contact-lookup-style';
            lookupStyle.textContent = `
                .modern-modal {
                    display: none;
                    position: fixed;
                    z-index: 1000;
                    left: 0;
                    top: 0;
                    width: 100%;
                    height: 100%;
                    background-color: rgba(0,0,0,0.4);
                    align-items: center;
                    justify-content: center;
                }
                .modern-modal .modal-content {
                    background-color: var(--wa-panel-modal-background, #fff);
                    color: var(--wa-panel-text-primary, #1a1a1a);
                    border: 1px solid var(--wa-panel-border-color, #ddd);
                    border-radius: 12px;
                    width: 90%;
                    max-width: 900px;
                    padding: 16px;
                    box-shadow: 0 4px 20px rgba(0,0,0,0.15);
                    display: flex;
                    flex-direction: column;
                    max-height: 85vh;
                    overflow: hidden;
                }
                /* 顶部工具条与底部操作条吸顶/吸底 */
                .modern-modal .lookup-toolbar {
                    position: sticky;
                    top: 0;
                    z-index: 2;
                    background: var(--wa-panel-modal-background, #fff);
                    border-bottom: 1px solid var(--wa-panel-border-color, #ddd);
                    padding-bottom: 8px;
                    margin-bottom: 8px;
                }
                .modern-modal .lookup-actions {
                    position: sticky;
                    bottom: 0;
                    z-index: 2;
                    background: var(--wa-panel-modal-background, #fff);
                    border-top: 1px solid var(--wa-panel-border-color, #ddd);
                    padding-top: 8px;
                    margin-top: 8px;
                }
                /* 结果区可滚动 */
                #lookupResults {
                    flex: 1 1 auto;
                    overflow: auto;
                    border: 1px solid var(--wa-panel-border-color, #ddd);
                    border-radius: 8px;
                    background: var(--wa-panel-background, #fff);
                }
                #lookupResults table { width: 100%; border-collapse: collapse; }
                #lookupResults th, #lookupResults td { border: 1px solid var(--wa-panel-table-border, #ccc); padding: 6px; font-size: 12px; }
                #lookupResults thead th { position: sticky; top: 0; background: var(--wa-panel-background, #fff); z-index: 1; }
                }
            `;
            document.head.appendChild(lookupStyle);
        }
    },

    bindEvents: function() {
        console.log('Binding events...');
        document.getElementById('allChats').addEventListener('click', () => this.loadChats('all'));
        document.getElementById('userChats').addEventListener('click', () => this.loadChats('users'));
        document.getElementById('groupChats').addEventListener('click', () => this.loadChats('groups'));
        document.getElementById('communityChats').addEventListener('click', () => this.loadChats('communities'));
        document.getElementById('addressBook').addEventListener('click', () => this.loadContacts());
        document.getElementById('labeledChats').addEventListener('click', () => this.loadChats('labeled'));
        document.getElementById('copySelectedChats').addEventListener('click', this.copySelectedChats);
        document.getElementById('backToList').addEventListener('click', this.showChatList);

        // Add event listener for closing the modal
        document.querySelector('.close').addEventListener('click', () => {
            document.getElementById('groupDetailsModal').style.display = 'none';
        });

        // Close the modal when clicking outside of it
        window.addEventListener('click', (event) => {
            const modal = document.getElementById('groupDetailsModal');
            if (event.target === modal) {
                modal.style.display = 'none';
            }
        });
        document.getElementById('markSelectedChats').addEventListener('click', () => this.markSelectedChats());
        // 查看过去成员和导出群组成员数据
        document.getElementById('togglePastMembers').addEventListener('click', this.togglePastMembers.bind(this));
        document.getElementById('exportGroupMembers').addEventListener('click', this.exportGroupMembers.bind(this));

        console.log('Events binding complete');
    },

    initializeTable: function(type) {
        const thead = document.querySelector('#chatList thead');
        const tbody = document.querySelector('#chatList tbody');
        tbody.innerHTML = '';
    
        let headerHTML = `<tr><th><input type="checkbox" id="selectAll"></th>`;
    
        switch(type) {
            case 'all':
            case 'users':
            case 'chats':
                headerHTML += `
                    <th class="sortable" data-sort="name">名称 ▼</th>
                    <th>WID</th>
                    <th class="sortable" data-sort="labels">标签 ▼</th>
                    <th id="typeHeader" class="sortable" data-sort="type">类型 ▼</th>
                    <th id="statusHeader">状态</th>
                    <th>其他信息</th>
                    <th id="operationHeader">操作</th>
                `;
                break;
            case 'groups':
            case 'communities':
                headerHTML += `
                    <th>头像</th>
                    <th class="sortable" data-sort="name">名称 ▼</th>
                    <th>WID</th>
                    <th class="sortable" data-sort="labels">标签 ▼</th>
                    <th>其他信息</th>
                    <th id="operationHeader">操作</th>
                `;
                break;
            case 'contacts':
                headerHTML += `
                    <th>名称</th>
                    <th>完整ID</th>
                    <th>标签</th>
                    <th>类型</th>
                    <th>状态</th>
                    <th>其他信息</th>
                `;
                break;
            case 'labels':
                headerHTML += `
                    <th>名称</th>
                    <th>ID</th>
                    <th>颜色</th>
                    <th>计数</th>
                    <th>颜色索引</th>
                    <th>操作</th>
                `;
                break;
        }
    
        headerHTML += `</tr>`;
        thead.innerHTML = headerHTML;
    
        // 重新绑定全选事件
        const selectAllCheckbox = document.getElementById('selectAll');
        if (selectAllCheckbox) {
            selectAllCheckbox.addEventListener('change', this.toggleSelectAll);
        }

        // 让tbody的checkbox单元格可点击
        setTimeout(() => {
            document.querySelectorAll('#chatList tbody tr').forEach(row => {
                const cbCell = row.querySelector('td');
                if (cbCell) cbCell.classList.add('checkbox-cell');
            });
        }, 0);

        // 如果是联系人视图，绑定过滤按钮事件
        if (type === 'contacts') {
            this.bindContactFilterEvents();
        }        
    
        // 重新绑定排序事件
        document.querySelectorAll('#chatList th.sortable').forEach(th => {
            th.addEventListener('click', () => this.sortTable(th.dataset.sort));
        });
    },
    currentContactType: 'all', // 可以是 'all', 'cus', 或 'lid'
    currentListType: null, 
    contacts: [], // 用于存储所有联系人
    filteredContacts: [],
    pageSize: 200, // 每页显示的联系人数量
    currentPage: 0, // 当前页码    

    loadChats: async function(type) {
        document.getElementById(this.config.contactSearchInputId).value = '';
        this.currentContactType = type;
        this.currentListType = 'chats'; // 添加这一行
        this.initializeSearch();
        try {
            let chats;
            switch (type) {
                case 'all':
                    chats = await WPP.chat.list();
                    break;
                case 'users':
                    chats = await WPP.chat.list({onlyUsers: true});
                    break;
                case 'groups':
                    // 先获取所有群组
                    const allGroups = await WPP.chat.list({onlyGroups: true});
                    // 再获取所有社区
                    const allCommunities = await WPP.chat.list({onlyCommunities: true});
                    // 使用 Set 来存储社区 ID，以便快速查找
                    const communityIds = new Set(allCommunities.map(c => c.id._serialized));
                    // 过滤掉在社区列表中的群组
                    chats = allGroups.filter(group => !communityIds.has(group.id._serialized));
                    break;
                case 'communities':
                    chats = await WPP.chat.list({onlyCommunities: true});
                    break;
                case 'labeled':
                    const allLabels = await WPP.labels.getAllLabels();
                    if (allLabels.length === 0) {
                        alert('没有找到任何标签');
                    } else {
                        this.displayLabels(allLabels);
                    }
                    return;
                default:
                    chats = await WPP.chat.list();
            }
            this.hideContactFilterButtons();
            this.initializeTable(type);
            this.displayChats(chats, type);
            this.bindChatListScroll();
        } catch (error) {
            console.error('加载聊天列表失败:', error);
            alert('加载聊天列表失败');
        }
    },

    loadContacts: async function() {
        document.getElementById(this.config.contactSearchInputId).value = '';
        this.currentContactType = 'all';
        this.currentListType = 'contacts';
        this.initializeSearch();
        try {
            this.contacts = await WPP.contact.list();
            this.filteredContacts = this.contacts;
            this.currentPage = 0;
            this.initializeTable('contacts');
            this.addFilterButtons(); // 确保每次都添加过滤按钮
            this.renderContacts();
            this.bindContactListScroll(); // 新增：绑定联系人列表的滚动事件
        } catch (error) {
            console.error('加载通讯录失败:', error);
            alert('加载通讯录失败: ' + error.message);
        }
    },
    
    hideContactFilterButtons: function() {
        const buttonContainer = document.querySelector('.contact-filter-buttons');
        if (buttonContainer) {
            buttonContainer.style.display = 'none';
        }
    },

    displayChats: async function(chats, type) {
        this.initializeTable(type);
        const tbody = document.querySelector('#chatList tbody');
        if (!tbody) {
            console.error('无法找到聊天列表的tbody元素');
            return;
        }
        tbody.innerHTML = '';
    
        const isGroupOrCommunity = type === 'groups' || type === 'communities';
    
        for (const chat of chats) {
            const tr = document.createElement('tr');
            const wid = chat.id._serialized; // 这是完整的 WID
            const contact = await WPP.contact.get(wid);
    
            const name = contact.name || contact.pushname || '未知';
            const labels = Array.isArray(contact.labels) ? contact.labels.join(', ') : '无';
            let otherInfo = '';
            let operationColumn = '';
            let status = '';
            let chatType = '';
            let avatarUrl = '';
    
            if (isGroupOrCommunity) {
                try {
                    avatarUrl = await WPP.contact.getProfilePictureUrl(wid);
                } catch (e) {
                    console.warn('获取头像失败:', wid, e);
                }
                const groupInfo = await this.getGroupInfo(wid);
                const memberStatus = await this.getGroupMemberStatus(wid);
                const memberStatusText = this.getMemberStatusText(memberStatus);
    
                const canSendMessage = !groupInfo.isAnnounceGrpRestrict || memberStatus.isAdmin;
    
                otherInfo = `
                    成员数: ${groupInfo.size || 'unknown'} 
                    ${this.getIcon(canSendMessage)} 可发送消息 
                    ${this.getIcon(!groupInfo.isAnnounceGrpRestrict)} 所有成员可发言
                    我的身份: ${memberStatusText}
                `;
                operationColumn = `
                    <button class="viewGroupDetails" data-id="${wid}">群详情</button>
                `;
                chatType = type === 'groups' ? 'group' : 'community';
            } else {
                status = chat.unreadCount > 0 ? `${chat.unreadCount} 条未读` : '已读';
                otherInfo = `${this.getIcon(chat.isReadOnly)} 只读 ${this.getIcon(chat.isLocked)} 锁定 ${this.getIcon(chat.notSpam)} 非欺诈`;
                chatType = this.getChatType(chat, contact);
            }
    
            let rowHTML = `
                <td class="checkbox-cell"><input type="checkbox" value="${wid}"></td>
            `;

            if (isGroupOrCommunity) {
                rowHTML += `
                    <td class="avatar-cell">${avatarUrl ? `<img src="${avatarUrl}" alt="avatar" onerror="this.style.display='none'">` : ''}</td>
                `;
            }

            rowHTML += `
                <td class="selectable" title="${name}">${name}</td>
                <td class="selectable" title="${wid}">${wid}</td>
                <td class="selectable" title="${labels}">${labels}</td>
            `;
    
            if (!isGroupOrCommunity) {
                rowHTML += `
                    <td class="selectable" title="${chatType}">${chatType}</td>
                    <td class="selectable">${status}</td>
                `;
            }
    
            rowHTML += `
                <td class="selectable">${otherInfo}</td>
                <td>${operationColumn}</td>
            `;
    
            tr.innerHTML = rowHTML;
            tbody.appendChild(tr);
    
            // 让checkbox单元格可点击切换勾选
            const cbCell = tr.querySelector('td.checkbox-cell');
            const cb = cbCell?.querySelector('input[type="checkbox"]');
            if (cbCell && cb) {
                cbCell.addEventListener('click', (e) => {
                    if (e.target !== cb) {
                        cb.checked = !cb.checked;
                        cb.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                });
            }
    
            // 添加事件监听器
            if (isGroupOrCommunity) {
                tr.querySelector('.viewGroupDetails').addEventListener('click', (e) => {
                    e.stopPropagation();
                    this.viewGroupDetails(e.target.dataset.id);
                });
            }
        }
    
        const markSelectedChats = document.getElementById('markSelectedChats');
        if (markSelectedChats) markSelectedChats.style.display = '';
    },
    
    renderContacts: function() {
        const tbody = document.querySelector('#chatList tbody');
        const start = this.currentPage * this.pageSize;
        const end = start + this.pageSize;
        const contactsToRender = this.filteredContacts.slice(start, end);
        
        // 创建文档片段来存储新行，提高性能
        const fragment = document.createDocumentFragment();
        
        contactsToRender.forEach(contact => {
            const tr = this.createContactRow(contact);
            fragment.appendChild(tr);
        });
        
        // 将新行添加到表格中
        tbody.appendChild(fragment);

        // 如果还有更多联系人可以加载，添加一个加载指示器
        if (end < this.filteredContacts.length) {
            this.addLoadingIndicator();
        } else {
            this.removeLoadingIndicator();
        }
    },
    
    getVisibleContacts: function(searchTerm = '') {
        const terms = searchTerm.toLowerCase().split(/\s+/);
        return this.contacts.filter(contact => {
            const fullId = typeof contact.id === 'string' ? contact.id : (contact.id._serialized || contact.id.user || '');
            const name = `${contact.name || ''} ${contact.pushname || ''}`.toLowerCase();
            const matchesSearch = terms.every(term => fullId.includes(term) || name.includes(term));
            const matchesType = this.currentContactType === 'all' || 
                                (this.currentContactType === 'cus' && fullId.endsWith('@c.us')) || 
                                (this.currentContactType === 'lid' && fullId.endsWith('@lid'));
            return matchesSearch && matchesType;
        });
    },
    
    createContactRow: function(contact) {
        const tr = document.createElement('tr');
        const name = `${contact.name || ''} ${contact.pushname ? `(${contact.pushname})` : ''}`.trim() || '未知';
        const labels = contact.labels ? contact.labels.join(', ') : '无';
        const type = contact.isBusiness ? '商业账户' : '个人账户';
        const status = contact.isMyContact ? '已保存' : '未保存';
        const otherInfo = `企业账户: ${this.getIcon(contact.isEnterprise)} SMB: ${this.getIcon(contact.isSmb)}`;
    
        tr.innerHTML = `
            <td><input type="checkbox" value="${contact.id}"></td>
            <td>${name}</td>
            <td>${contact.id}</td>
            <td>${labels}</td>
            <td>${type}</td>
            <td>${status}</td>
            <td>${otherInfo}</td>
        `;
    
        return tr;
    },

    addLoadingIndicator: function() {
        const tbody = document.querySelector('#chatList tbody');
        let loadingRow = tbody.querySelector('.loading-row');
        if (!loadingRow) {
            loadingRow = document.createElement('tr');
            loadingRow.className = 'loading-row';
            loadingRow.innerHTML = '<td colspan="7" style="text-align: center;">加载更多...</td>';
            tbody.appendChild(loadingRow);
        }
    },

    removeLoadingIndicator: function() {
        const loadingRow = document.querySelector('#chatList tbody .loading-row');
        if (loadingRow) {
            loadingRow.remove();
        }
    },

    handleScroll: function() {
        const chatListContainer = document.getElementById('chatListContainer');
        if (chatListContainer.scrollTop + chatListContainer.clientHeight >= chatListContainer.scrollHeight - 200) {
            this.loadMoreContacts();
        }
    },
    
    bindInfiniteScroll: function() {
        const chatListContainer = document.getElementById('chatListContainer');
        chatListContainer.addEventListener('scroll', this.debounce(this.handleScroll.bind(this), 200));
    },
    
    loadMoreContacts: function() {
        if (this.currentPage * this.pageSize < this.filteredContacts.length) {
            this.currentPage++;
            this.renderContacts();
        }
    },
    
    bindChatListScroll: function() {
        const chatListContainer = document.getElementById('chatListContainer');
        chatListContainer.removeEventListener('scroll', this.handleContactScroll);
        chatListContainer.removeEventListener('scroll', this.handleChatScroll);
        chatListContainer.addEventListener('scroll', this.handleChatScroll.bind(this));
    },

    bindContactListScroll: function() {
        const chatListContainer = document.getElementById('chatListContainer');
        chatListContainer.removeEventListener('scroll', this.handleChatScroll);
        chatListContainer.removeEventListener('scroll', this.handleContactScroll);
        chatListContainer.addEventListener('scroll', this.handleContactScroll.bind(this));
    },

    handleChatScroll: function() {
        if (this.currentListType !== 'chats') return;
        
        // 处理聊天列表的滚动逻辑
        // 如果需要实现聊天列表的无限滚动，可以在这里添加相关代码
    },

    handleContactScroll: function() {
        if (this.currentListType !== 'contacts') return;
        
        const chatListContainer = document.getElementById('chatListContainer');
        if (chatListContainer.scrollTop + chatListContainer.clientHeight >= chatListContainer.scrollHeight - 200) {
            this.loadMoreContacts();
        }
    },

    addFilterButtons: function() {
        const chatListContainer = document.getElementById('chatListContainer');
        if (!chatListContainer) {
            console.error('chatListContainer not found');
            return;
        }
    
        // 移除现有的过滤按钮（如果有的话）
        let existingButtonContainer = chatListContainer.querySelector('.contact-filter-buttons');
        if (existingButtonContainer) {
            existingButtonContainer.remove();
        }
    
        let buttonContainer = document.createElement('div');
        buttonContainer.className = 'contact-filter-buttons';
        chatListContainer.insertBefore(buttonContainer, chatListContainer.firstChild);
    
        buttonContainer.innerHTML = `
            <button id="allContacts" class="contact-filter-btn active">所有联系人</button>
            <button id="cusContacts" class="contact-filter-btn">@c.us联系人</button>
            <button id="lidContacts" class="contact-filter-btn">@lid联系人</button>
        `;
    
        this.bindContactFilterEvents();
    },
    
    bindContactFilterEvents: function() {
        const allContactsBtn = document.getElementById('allContacts');
        const cusContactsBtn = document.getElementById('cusContacts');
        const lidContactsBtn = document.getElementById('lidContacts');
    
        if (allContactsBtn) allContactsBtn.addEventListener('click', () => this.filterContacts('all'));
        if (cusContactsBtn) cusContactsBtn.addEventListener('click', () => this.filterContacts('cus'));
        if (lidContactsBtn) lidContactsBtn.addEventListener('click', () => this.filterContacts('lid'));
    },
    
    filterContacts: function(type) {
        this.currentContactType = type;
        this.currentPage = 0;
        const searchTerm = document.getElementById(this.config.contactSearchInputId).value.toLowerCase();
        this.filteredContacts = this.getVisibleContacts(searchTerm);
        
        // 清空现有内容并重新渲染
        const tbody = document.querySelector('#chatList tbody');
        tbody.innerHTML = '';
        this.renderContacts();

        // 更新按钮样式
        document.querySelectorAll('.contact-filter-btn').forEach(btn => {
            btn.classList.toggle('active', btn.id === `${type}Contacts`);
        });
    },

    getChatType: function(chat, contact) {
        if (chat.isGroup) return '群组';
        if (chat.isCommunity) return '社区';
        if (contact.isBusiness) return '商业账户';
        return '个人';
    },

    getIcon: function(condition) {
        return condition ? 
            '<span class="icon icon-check">✅</span>' : 
            '<span class="icon icon-cross">❌</span>';
    },

    toggleLabelSelector: function() {
        const labelSelector = document.getElementById('labelSelector');
        labelSelector.style.display = labelSelector.style.display === 'none' ? 'block' : 'none';
    },

    copySelectedChats: function() {
        const selectedChats = Array.from(document.querySelectorAll('#chatList tbody input[type="checkbox"]:checked'))
            .map(checkbox => checkbox.value);
        copyToClipboard(JSON.stringify(selectedChats, null, 2));
    },

    toggleSelectAll: function() {
        const isChecked = this.checked;
        const visibleRows = document.querySelectorAll('#chatList tbody tr:not([style*="display: none"])');
        visibleRows.forEach(row => {
            const checkbox = row.querySelector('input[type="checkbox"]');
            if (checkbox) {
                checkbox.checked = isChecked;
            }
        });
    },

    handleSearch: function() {
        const searchTerm = document.getElementById(this.config.contactSearchInputId).value.toLowerCase();
        
        if (this.currentListType === 'contacts') {
            // 处理联系人列表的搜索
            this.currentPage = 0;
            this.filteredContacts = this.getVisibleContacts(searchTerm);
            const tbody = document.querySelector('#chatList tbody');
            tbody.innerHTML = '';
            this.renderContacts();
        } else {
            // 处理其他类型列表的搜索
            const rows = document.querySelectorAll('#chatList tbody tr');
            rows.forEach(row => {
                const text = row.textContent.toLowerCase();
                row.style.display = text.includes(searchTerm) ? '' : 'none';
            });
        }
    },

    debounce: function(func, wait) {
        let timeout;
        return function executedFunction(...args) {
            const later = () => {
                clearTimeout(timeout);
                func(...args);
            };
            clearTimeout(timeout);
            timeout = setTimeout(later, wait);
        };
    },
    
    throttle: function(func, limit) {
        let inThrottle;
        return function() {
            const args = arguments;
            const context = this;
            if (!inThrottle) {
                func.apply(context, args);
                inThrottle = true;
                setTimeout(() => inThrottle = false, limit);
            }
        };
    },
    
    initializeSearch: function() {
        const searchInput = document.getElementById(this.config.contactSearchInputId);
        searchInput.removeEventListener('input', this.debouncedHandleSearch);
        this.debouncedHandleSearch = this.debounce(this.handleSearch.bind(this), 300);
        searchInput.addEventListener('input', this.debouncedHandleSearch);
    },

    sortTable: function(column) {
        const tbody = document.querySelector('#chatList tbody');
        const rows = Array.from(tbody.querySelectorAll('tr'));
        const columnIndex = this.getColumnIndex(column);
        if (columnIndex < 0) return;

        rows.sort((a, b) => {
            let aValue = (a.children[columnIndex] && a.children[columnIndex].textContent) || '';
            let bValue = (b.children[columnIndex] && b.children[columnIndex].textContent) || '';

            if (column === 'type') {
                return aValue.localeCompare(bValue);
            } else {
                return aValue.localeCompare(bValue, undefined, {numeric: true, sensitivity: 'base'});
            }
        });

        // 更新排序图标
        const th = document.querySelector(`th[data-sort="${column}"]`);
        if (th && th.textContent.includes('▼')) {
            rows.reverse();
            th.textContent = th.textContent.replace('▼', '▲');
        } else if (th) {
            th.textContent = th.textContent.replace('▲', '▼');
        }

        // 重新插入排序后的行
        rows.forEach(row => tbody.appendChild(row));
    },

    getColumnIndex: function(column) {
        const headers = Array.from(document.querySelectorAll('#chatList thead th'));
        const target = headers.find(h => h.dataset && h.dataset.sort === column);
        if (target) return headers.indexOf(target);
        // 兜底（兼容旧结构）
        if (column === 'name') return 1;
        if (column === 'labels') return 3;
        if (column === 'type') return 4;
        return -1;
    },

    viewGroupDetails: async function(groupId) {
        try {
            const chat = await WPP.chat.get(groupId);
            const isCommunity = chat.isCommunity;
            let displayName = chat && chat.name ? chat.name : '';
            if (!displayName) {
                try {
                    const fallbackContact = await WPP.contact.get(groupId);
                    if (fallbackContact && fallbackContact.name) {
                        displayName = fallbackContact.name;
                    }
                } catch (fallbackErr) {
                    console.warn('回退获取群名称失败:', groupId, fallbackErr);
                }
            }
            let participants, pastParticipants;
    
            try {
                if (isCommunity) {
                    participants = await WPP.community.getParticipants(groupId);
                    pastParticipants = []; // 社区可能没有过去成员的概念
                } else {
                    participants = await WPP.group.getParticipants(groupId);
                    pastParticipants = await WPP.group.getPastParticipants(groupId);
                }
            } catch (error) {
                console.error('获取群组/社区成员失败:', error);
                participants = [];
                pastParticipants = [];
            }
    
            const modal = document.getElementById('groupDetailsModal');
            const groupInfo = modal.querySelector('#groupInfo');
            const currentMembersTbody = modal.querySelector('#groupMemberList tbody');
            const pastMembersTbody = modal.querySelector('#pastMemberList tbody');
    
            if (!groupInfo || !currentMembersTbody) {
                console.error('群组/社区详情元素未找到');
                return;
            }
    
            const myStatus = isCommunity ? 
                await this.getCommunityMemberStatus(groupId) : 
                await this.getGroupMemberStatus(groupId);
            const myStatusText = this.getMemberStatusText(myStatus);
    
            // 更新群组/社区信息
            let groupAvatarUrl = '';
            try {
                groupAvatarUrl = await WPP.contact.getProfilePictureUrl(groupId);
            } catch (e) {
                console.warn('获取群头像失败:', groupId, e);
            }

            groupInfo.innerHTML = `
                <div class="group-info-header">
                    <div class="group-title-and-meta">
                        <h2>${displayName || '群组'}</h2>
                        <p><strong>${isCommunity ? '社区' : '群组'}ID:</strong> ${groupId}</p>
                        <p><strong>成员数量:</strong> ${participants.length}</p>
                        <p><strong>我的身份:</strong> ${myStatusText}</p>
                        <p><strong>是否可发送消息:</strong> ${this.getIcon(!chat.isBroadcast)}</p>
                        ${!isCommunity ? `<p><strong>是否仅管理员可发言:</strong> ${this.getIcon(chat.groupMetadata?.announce || false)}</p>` : ''}
                    </div>
                    ${groupAvatarUrl ? `<img class=\"group-avatar-large\" src=\"${groupAvatarUrl}\" alt=\"avatar\" onerror=\"this.style.display='none'\">` : ''}
                </div>
            `;
    
            // 更新当前成员数量
            const currentMembersCount = modal.querySelector('#currentMembersCount');
            if (currentMembersCount) {
                currentMembersCount.textContent = `(${participants.length})`;
            }
    
            // 更新过去成员数量和显示（仅对群组）
            const pastMembersSection = modal.querySelector('.past-members-section');
            if (pastMembersSection) {
                if (isCommunity) {
                    pastMembersSection.style.display = 'none';
                } else {
                    pastMembersSection.style.display = 'block';
                    const pastMembersCount = modal.querySelector('#pastMembersCount');
                    if (pastMembersCount) {
                        pastMembersCount.textContent = `(${pastParticipants.length})`;
                    }
                }
            }
    
            // 更新当前成员列表
            await this.updateGroupMembers(currentMembersTbody, participants, isCommunity);

            // 更新过去成员列表（仅对群组）
            if (!isCommunity && pastMembersTbody) {
                if (Array.isArray(pastParticipants)) {
                    await this.updatePastMembers(pastMembersTbody, pastParticipants);
                } else {
                    console.warn('pastParticipants 不是数组，可能是空或未定义');
                    pastMembersTbody.innerHTML = '<tr><td colspan="6">无法获取过去成员信息</td></tr>';
                }
            }
    
            // 更新按钮容器
            let buttonContainer = modal.querySelector('.group-action-buttons');
            if (!buttonContainer) {
                buttonContainer = document.createElement('div');
                buttonContainer.className = 'group-action-buttons';
                modal.querySelector('.modal-content').appendChild(buttonContainer);
            }

            // 更新按钮
            buttonContainer.innerHTML = `
                ${!isCommunity ? `
                    <div>
                        <input type="checkbox" id="useCommunityMethods" />
                        <label for="useCommunityMethods">使用社区方法</label>
                    </div>
                ` : ''}
                <div>
                    <input type="checkbox" id="preferLid" />
                    <label for="preferLid">优先使用LID</label>
                </div>
                <button id="promoteSelected">提升为${isCommunity ? '社区' : '群组'}管理员</button>
                <button id="demoteSelected">取消${isCommunity ? '社区' : '群组'}管理员</button>
                <button id="removeSelected">移除成员</button>
            `;

            // 添加事件监听器
            this.addGroupDetailsEventListeners(modal, groupId, isCommunity);

            modal.style.display = 'block';

        } catch (error) {
            console.error('加载群组/社区详情失败:', error);
            alert('加载群组/社区详情失败: ' + error.message);
        }
    },
    
    addGroupDetailsEventListeners: function(modal, groupId, isCommunity) {
        // 搜索功能
        const searchInput = modal.querySelector('#memberSearchInput');
        searchInput.addEventListener('input', () => this.searchMembers(searchInput.value));

        // 全选功能
        const selectAllCurrent = modal.querySelector('#selectAllCurrent');
        const selectAllPast = modal.querySelector('#selectAllPast');

        selectAllCurrent.addEventListener('change', (e) => {
            const checkboxes = modal.querySelectorAll('#groupMemberList tbody .member-checkbox');
            checkboxes.forEach(checkbox => checkbox.checked = e.target.checked);
        });

        selectAllPast.addEventListener('change', (e) => {
            const checkboxes = modal.querySelectorAll('#pastMemberList tbody .member-checkbox');
            checkboxes.forEach(checkbox => checkbox.checked = e.target.checked);
        });

        // 群组操作按钮
        modal.querySelector('#promoteSelected').addEventListener('click', () => this.performGroupAction(groupId, 'promote', isCommunity));
        modal.querySelector('#demoteSelected').addEventListener('click', () => this.performGroupAction(groupId, 'demote', isCommunity));
        modal.querySelector('#removeSelected').addEventListener('click', () => this.performGroupAction(groupId, 'remove', isCommunity));

        // 导出成员数据
        modal.querySelector('#exportGroupMembers').addEventListener('click', () => this.exportGroupMembers(groupId));

        // 复制选中ID
        modal.querySelector('#copySelectedIds').addEventListener('click', () => this.copySelectedIds());

        // 关闭按钮
        const closeButton = modal.querySelector('.close');
        if (closeButton) {
            closeButton.onclick = function() {
                modal.style.display = 'none';
            };
        }

        // 点击模态窗口外部关闭
        window.onclick = function(event) {
            if (event.target == modal) {
                modal.style.display = 'none';
            }
        };

        if (!isCommunity) {
            const useCommunityMethodsCheckbox = modal.querySelector('#useCommunityMethods');
            if (useCommunityMethodsCheckbox) {
                useCommunityMethodsCheckbox.addEventListener('change', (e) => {
                    const promoteButton = modal.querySelector('#promoteSelected');
                    const demoteButton = modal.querySelector('#demoteSelected');
                    if (promoteButton && demoteButton) {
                        promoteButton.textContent = e.target.checked ? '提升为社区管理员' : '提升为群组管理员';
                        demoteButton.textContent = e.target.checked ? '取消社区管理员' : '取消群组管理员';
                    }
                });
            }
        }
    },
    
    searchMembers: function(query) {
        const rows = document.querySelectorAll('#groupMemberList tbody tr, #pastMemberList tbody tr');
        query = query.toLowerCase();
        rows.forEach(row => {
            const text = row.textContent.toLowerCase();
            row.style.display = text.includes(query) ? '' : 'none';
        });
    
        // 更新全选复选框状态
        this.updateSelectAllCheckboxes();
    },

    updateSelectAllCheckboxes: function() {
        const updateCheckbox = (tableId, selectAllId) => {
            const table = document.getElementById(tableId);
            const visibleCheckboxes = table.querySelectorAll('tbody tr:not([style*="display: none"]) .member-checkbox');
            const selectAllCheckbox = document.getElementById(selectAllId);
            selectAllCheckbox.checked = visibleCheckboxes.length > 0 && Array.from(visibleCheckboxes).every(cb => cb.checked);
        };
    
        updateCheckbox('groupMemberList', 'selectAllCurrent');
        updateCheckbox('pastMemberList', 'selectAllPast');
    }, 
    
    copySelectedIds: function() {
        const selectedRows = document.querySelectorAll('#groupMemberList tbody tr input:checked, #pastMemberList tbody tr input:checked');
        const selectedIds = Array.from(selectedRows).map(checkbox => checkbox.value);
        if (selectedIds.length > 0) {
            navigator.clipboard.writeText(selectedIds.join('\n'))
                .then(() => alert('选中的ID已复制到剪贴板'))
                .catch(err => console.error('复制失败:', err));
        } else {
            alert('请先选择成员');
        }
    },

    updateGroupActionButtons: function(groupId, isCommunity, buttonContainer) {
        if (!buttonContainer) {
            console.error('按钮容器未找到');
            return;
        }

        buttonContainer.innerHTML = `
            ${!isCommunity ? `
                <div>
                    <input type="checkbox" id="useCommunityMethods" />
                    <label for="useCommunityMethods">使用社区方法</label>
                </div>
            ` : ''}
            <div>
                <input type="checkbox" id="preferLid" />
                <label for="preferLid">优先使用LID</label>
            </div>
            <button id="promoteSelected">提升为${isCommunity ? '社区' : '群组'}管理员</button>
            <button id="demoteSelected">取消${isCommunity ? '社区' : '群组'}管理员</button>
            <button id="removeSelected">移除成员</button>
        `;

        const promoteButton = buttonContainer.querySelector('#promoteSelected');
        const demoteButton = buttonContainer.querySelector('#demoteSelected');
        const removeButton = buttonContainer.querySelector('#removeSelected');

        if (!isCommunity) {
            const useCommunityMethodsCheckbox = buttonContainer.querySelector('#useCommunityMethods');
            if (useCommunityMethodsCheckbox) {
                useCommunityMethodsCheckbox.addEventListener('change', () => {
                    promoteButton.textContent = useCommunityMethodsCheckbox.checked ? '提升为社区管理员' : '提升为群组管理员';
                    demoteButton.textContent = useCommunityMethodsCheckbox.checked ? '取消社区管理员' : '取消群组管理员';
                });
            }
        }

        // 添加新的事件监听器
        promoteButton.addEventListener('click', () => this.performGroupAction(groupId, 'promote', isCommunity));
        demoteButton.addEventListener('click', () => this.performGroupAction(groupId, 'demote', isCommunity));
        removeButton.addEventListener('click', () => this.performGroupAction(groupId, 'remove', isCommunity));
    },

    updateGroupMembers: async function(tbody, participants, isCommunity) {
        tbody.innerHTML = '';
        const sortedParticipants = participants.sort((a, b) => {
            if (a.isAdmin !== b.isAdmin) return a.isAdmin ? -1 : 1;
            const nameA = this.getSortableName(a, isCommunity);
            const nameB = this.getSortableName(b, isCommunity);
            return nameA.localeCompare(nameB);
        });
    
        const getParticipantInfo = async (participant) => {
            const participantId = isCommunity ? participant.id : (participant.id._serialized || participant.id);
            try {
                const [contact, status] = await Promise.all([
                    WPP.contact.get(participantId),
                    WPP.contact.getStatus(participantId).catch(() => '无状态')
                ]);
                return {
                    id: participantId,
                    name: contact?.pushname || '未知',
                    status: status || '无状态',
                    isAdmin: participant.isAdmin
                };
            } catch (error) {
                console.error(`获取成员 ${participantId} 信息失败:`, error);
                return {
                    id: participantId,
                    name: '未知',
                    status: '无法获取状态',
                    isAdmin: participant.isAdmin
                };
            }
        };
    
        const participantInfos = await Promise.all(sortedParticipants.map(getParticipantInfo));
    
        participantInfos.forEach(info => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><input type="checkbox" class="member-checkbox" value="${info.id}"></td>
                <td class="selectable">${info.name}</td>
                <td class="selectable">${info.id}</td>
                <td class="selectable">${info.status}</td>
                <td>${info.isAdmin ? '管理员' : '成员'}</td>
            `;
            if (info.isAdmin) {
                tr.classList.add('admin-row');
            }
            tbody.appendChild(tr);
        });
    
        // 检查是否所有成员都被选中
        const checkAllSelected = () => {
            const allCheckboxes = tbody.querySelectorAll('.member-checkbox');
            const allChecked = Array.from(allCheckboxes).every(cb => cb.checked);
            document.getElementById('selectAllCurrent').checked = allChecked;
        };
    
        tbody.querySelectorAll('.member-checkbox').forEach(checkbox => {
            checkbox.addEventListener('change', checkAllSelected);
        });
    },

    getSortableName: function(participant, isCommunity) {
        // 尝试获取可用于排序的名称，如果都不可用则返回空字符串
        return (participant.name || participant.pushname || 
                (isCommunity ? participant.id : (participant.id.user || participant.id._serialized)) || 
                '').toString();
    },

    getParticipantName: function(participant) {
        return participant.name || participant.pushname || '未知';
    },

    getParticipantPhone: function(participant, isCommunity) {
        if (isCommunity) {
            return participant.id.split('@')[0];
        } else {
            return participant.id.user || (participant.id._serialized ? participant.id._serialized.split('@')[0] : '未知');
        }
    },
    
    getCommunityMemberStatus: async function(communityId) {
        try {
            const participants = await WPP.community.getParticipants(communityId);
            const me = WPP.whatsapp.UserPrefs.getMaybeMeUser();
            const myParticipant = participants.find(p => p.id === me);
            return {
                isAdmin: myParticipant ? myParticipant.isAdmin : false,
                isMember: !!myParticipant,
                isRestrictedMember: false // 假设社区没有受限成员的概念
            };
        } catch (error) {
            console.error('获取社区成员状态失败:', error);
            return {
                isAdmin: false,
                isMember: false,
                isRestrictedMember: false
            };
        }
    },

    updatePastMembers: async function(tbody, pastParticipants) {
        tbody.innerHTML = '';
    
        const getPastParticipantInfo = async (pastParticipant) => {
            try {
                const [contact, status] = await Promise.all([
                    WPP.contact.get(pastParticipant.id),
                    WPP.contact.getStatus(pastParticipant.id).catch(() => '无状态')
                ]);
                return {
                    id: pastParticipant.id,
                    name: contact?.pushname || '未知',
                    status: status || '无状态',
                    leaveTime: new Date(pastParticipant.leaveTs * 1000).toLocaleString(),
                    leaveReason: pastParticipant.leaveReason || '未知'
                };
            } catch (error) {
                console.error(`获取过去成员 ${pastParticipant.id} 信息失败:`, error);
                return {
                    id: pastParticipant.id,
                    name: '未知',
                    status: '无法获取状态',
                    leaveTime: new Date(pastParticipant.leaveTs * 1000).toLocaleString(),
                    leaveReason: pastParticipant.leaveReason || '未知'
                };
            }
        };
    
        const pastParticipantInfos = await Promise.all(pastParticipants.map(getPastParticipantInfo));
    
        pastParticipantInfos.forEach(info => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><input type="checkbox" class="member-checkbox" value="${info.id}"></td>
                <td class="selectable">${info.name}</td>
                <td class="selectable">${info.id}</td>
                <td class="selectable">${info.status}</td>
                <td class="selectable">${info.leaveTime}</td>
                <td class="selectable">${info.leaveReason}</td>
            `;
            tbody.appendChild(tr);
        });
    
        // 检查是否所有过去成员都被选中
        const checkAllSelected = () => {
            const allCheckboxes = tbody.querySelectorAll('.member-checkbox');
            const allChecked = Array.from(allCheckboxes).every(cb => cb.checked);
            document.getElementById('selectAllPast').checked = allChecked;
        };
    
        tbody.querySelectorAll('.member-checkbox').forEach(checkbox => {
            checkbox.addEventListener('change', checkAllSelected);
        });
    },

    togglePastMembers: function() {
        const pastMemberList = document.querySelector('.past-members-section .table-container');
        const toggleButton = document.getElementById('togglePastMembers');
        if (pastMemberList.style.display === 'none') {
            pastMemberList.style.display = 'block';
            toggleButton.textContent = '隐藏';
        } else {
            pastMemberList.style.display = 'none';
            toggleButton.textContent = '显示';
        }
    },

    performGroupAction: async function(groupId, action, isCommunity) {
        const selectedMembers = Array.from(document.querySelectorAll('.member-checkbox:checked')).map(cb => cb.value);
        if (selectedMembers.length === 0) {
            alert('请先选择成员');
            return;
        }

        let actionFunction;
        const useCommunityMethods = isCommunity || (document.getElementById('useCommunityMethods') && document.getElementById('useCommunityMethods').checked);

        if (useCommunityMethods && (action === 'promote' || action === 'demote')) {
            actionFunction = action === 'promote' ? WPP.community.promoteParticipants : WPP.community.demoteParticipants;
        } else {
            switch (action) {
                case 'promote':
                    actionFunction = WPP.group.promoteParticipants;
                    break;
                case 'demote':
                    actionFunction = WPP.group.demoteParticipants;
                    break;
                case 'remove':
                    actionFunction = isCommunity ? WPP.community.removeParticipants : WPP.group.removeParticipants;
                    break;
                default:
                    alert('无效的操作');
                    return;
            }
        }

        try {
            const preferLid = !!document.getElementById('preferLid')?.checked;
            let idsToUse = selectedMembers;
            if (preferLid) {
                idsToUse = await this.resolveIdsToLids(idsToUse);
            }
            try {
                await actionFunction(groupId, idsToUse);
            } catch (primaryErr) {
                if (!preferLid) {
                    // 回退：将WID转换为LID再次尝试
                    const lidIds = await this.resolveIdsToLids(selectedMembers);
                    const changed = JSON.stringify(lidIds) !== JSON.stringify(selectedMembers);
                    if (changed) {
                        await actionFunction(groupId, lidIds);
                    } else {
                        throw primaryErr;
                    }
                } else {
                    throw primaryErr;
                }
            }
            alert(`操作成功执行`);
            // 重新加载群组/社区详情
            this.viewGroupDetails(groupId);
        } catch (error) {
            console.error(`群组/社区操作失败:`, error);
            alert(`操作失败: ${error.message}`);
        }
    },

    showChatList: function() {
        document.getElementById('contactFunctions').style.display = 'block';
        document.getElementById('groupDetails').style.display = 'none';
    },

    getGroupInfo: async function(groupId) {
        try {
            const participants = await WPP.group.getParticipants(groupId);
            const chat = await WPP.chat.get(groupId);
            const me = WPP.whatsapp.UserPrefs.getMaybeMeLidUser();
            const isAdmin = participants.some(p => p.id._serialized === me && p.isAdmin);
            return {
                name: chat.name,
                isAdmin: isAdmin,
                size: participants.length,
                canSend: !chat.isBroadcast, // 假设非广播组都可以发送消息
                isAnnounceGrpRestrict: chat.groupMetadata?.announce || false
            };
        } catch (error) {
            console.error('获取群组信息失败:', error);
            return { name: 'Unknown', isAdmin: false, size: 'unknown', canSend: false, isAnnounceGrpRestrict: false };
        }
    },

    getGroupMemberStatus: async function(groupId) {
        try {
            const [isAdmin, isMember, isRestrictedMember] = await Promise.all([
                WPP.group.iAmAdmin(groupId),
                WPP.group.iAmMember(groupId),
                WPP.group.iAmRestrictedMember(groupId)
            ]);
            
            return {
                isAdmin,
                isMember,
                isRestrictedMember
            };
        } catch (error) {
            console.error('获取群组成员状态失败:', error);
            return {
                isAdmin: false,
                isMember: false,
                isRestrictedMember: false
            };
        }
    },
    
    getMemberStatusText: function(status) {
        if (status.isAdmin) return '管理员';
        if (status.isRestrictedMember) return '受限制的成员';
        if (status.isMember) return '成员';
        return '未知';
    },

    exportGroupMembers: async function(groupId) {
        try {
            const modal = document.getElementById('groupDetailsModal');
            const groupName = modal.querySelector('#groupInfo h2').textContent;
    
            const currentMembers = Array.from(modal.querySelectorAll('#groupMemberList tbody tr')).map(row => {
                return {
                    checkbox: '⬜',
                    memberType: '当前成员',
                    name: row.cells[1].textContent,
                    id: row.cells[2].textContent,
                    status: row.cells[3].textContent,
                    role: row.cells[4].textContent,
                    leaveTime: '',
                    leaveReason: ''
                };
            });
    
            const pastMembers = Array.from(modal.querySelectorAll('#pastMemberList tbody tr')).map(row => {
                return {
                    checkbox: '⬜',
                    memberType: '过去成员',
                    name: row.cells[1].textContent,
                    id: row.cells[2].textContent,
                    status: row.cells[3].textContent,
                    role: '',
                    leaveTime: row.cells[4].textContent,
                    leaveReason: row.cells[5].textContent
                };
            });
    
            let csvContent = "\uFEFF"; // BOM for Excel
            csvContent += "⬜,成员类型,昵称,完整ID,状态,身份,离开时间,离开原因\n";
    
            const escapeCSV = (field) => {
                if (field === null || field === undefined) {
                    return '';
                }
                field = field.toString();
                if (field.includes('"') || field.includes(',') || field.includes('\n')) {
                    return `"${field.replace(/"/g, '""')}"`;
                }
                return field;
            };
    
            [...currentMembers, ...pastMembers].forEach(member => {
                csvContent += [
                    member.checkbox,
                    escapeCSV(member.memberType),
                    escapeCSV(member.name),
                    escapeCSV(member.id),
                    escapeCSV(member.status),
                    escapeCSV(member.role),
                    escapeCSV(member.leaveTime),
                    escapeCSV(member.leaveReason)
                ].join(',') + '\n';
            });
    
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement("a");
            if (navigator.msSaveBlob) {
                navigator.msSaveBlob(blob, `群组成员_${groupName}_${groupId}.csv`);
            } else {
                link.href = URL.createObjectURL(blob);
                link.download = `群组成员_${groupName}_${groupId}.csv`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }
        } catch (error) {
            console.error('导出群组成员数据失败:', error);
            alert('导出群组成员数据失败: ' + error.message);
        }
    },

    closeMarkMenu: function(event) {
        if (!event.target.closest('.mark-menu') && !event.target.classList.contains('markButton') && event.target.id !== 'markSelectedChats') {
            const menu = document.querySelector('.mark-menu');
            if (menu) menu.remove();
            document.removeEventListener('click', ContactFunctions.closeMarkMenu);
        }
    },
    
    markSelectedChats: function() {
        const selectedChats = Array.from(document.querySelectorAll('#chatList tbody input[type="checkbox"]:checked'))
            .map(checkbox => {
                const row = checkbox.closest('tr');
                const typeColIndex = ContactFunctions.getColumnIndex('type');
                let typeText = '';
                if (typeColIndex >= 0 && row.children[typeColIndex]) {
                    typeText = row.children[typeColIndex].textContent;
                }
                return {
                    id: checkbox.value,
                    type: typeText
                };
            });
        
        if (selectedChats.length === 0) {
            alert('请先选择要标记的聊天');
            return;
        }
    
        this.showMarkOptions(selectedChats, document.getElementById('markSelectedChats'));
    },
    
    showMarkOptions: function(chats, targetElement) {
        const existingMenu = document.querySelector('.mark-menu');
        if (existingMenu) {
            existingMenu.remove();
        }
    
        const markMenu = document.createElement('div');
        markMenu.className = 'mark-menu';
    
        const rect = targetElement.getBoundingClientRect();
        markMenu.style.position = 'fixed';
        markMenu.style.top = `${rect.bottom}px`;
        markMenu.style.left = `${rect.left}px`;
        markMenu.style.zIndex = '10000'; 
    
        const chatIds = chats.map(chat => chat.id);
    
        const options = {
            '聊天操作': [
                { label: '置顶', action: async () => {
                    await Promise.all(chatIds.map(id => WPP.chat.pin(id)));
                }},
                { label: '取消置顶', action: async () => {
                    await Promise.all(chatIds.map(id => WPP.chat.unpin(id)));
                }},
                { label: '静音', action: async () => {
                    await this.muteChats(chatIds);
                }},
                { label: '取消静音', action: async () => {
                    await Promise.all(chatIds.map(id => WPP.chat.unmute(id)));
                }},
                { label: '归档', action: async () => {
                    await Promise.all(chatIds.map(id => WPP.chat.archive(id)));
                }},
                { label: '取消归档', action: async () => {
                    await Promise.all(chatIds.map(id => WPP.chat.unarchive(id)));
                }},
            ],
            '消息状态': [
                { label: '已读', action: async () => {
                    await Promise.all(chatIds.map(id => WPP.chat.markIsRead(id)));
                }},
                { label: '未读', action: async () => {
                    await Promise.all(chatIds.map(id => WPP.chat.markIsUnread(id)));
                }},
                { label: '正在记录', action: async () => {
                    await Promise.all(chatIds.map(id => WPP.chat.markIsRecording(id, 5000)));
                }},
                { label: '正在写作', action: async () => {
                    await Promise.all(chatIds.map(id => WPP.chat.markIsComposing(id, 5000)));
                }},
            ],
            '标签操作': [
                { label: '添加标签', action: async () => {
                    await this.addLabelToChats(chatIds);
                }},
                { label: '移除标签', action: async () => {
                    await this.removeLabelFromChats(chatIds);
                }},
            ],
            '群组管理': [
                { label: '添加成员', action: async () => {
                    await this.showGroupManagementWindow(chatIds, 'add');
                }},
                { label: '设为管理员', action: async () => {
                    await this.showGroupManagementWindow(chatIds, 'promote');
                }},
                { label: '降为普通成员', action: async () => {
                    await this.showGroupManagementWindow(chatIds, 'demote');
                }},
                { label: '移除成员', action: async () => {
                    await this.showGroupManagementWindow(chatIds, 'remove');
                }},
                { label: '群设置', action: async () => {
                    await this.showGroupSettingsWindow(chatIds);
                }},
                { label: '导出成员数据', action: async () => {
                    this.showExportOptions(chatIds);
                }},
                { label: '检查号码缺失', action: async () => {
                    await this.showMissingNumbersWindow(chatIds);
                }},
                { label: '退出群组', action: async () => {
                    await this.leaveSelectedGroups(chatIds);
                }},
            ],
        };
    
        Object.entries(options).forEach(([category, items]) => {
            const select = document.createElement('select');
            select.innerHTML = `<option value="">${category}</option>`;
            items.forEach(item => {
                const option = document.createElement('option');
                option.value = item.label;
                option.textContent = item.label;
                select.appendChild(option);
            });
            select.onchange = async (e) => {
                const selectedAction = items.find(item => item.label === e.target.value);
                if (selectedAction) {
                    try {
                        await selectedAction.action();
                        markMenu.remove();
                    } catch (error) {
                        console.error('操作执行失败:', error);
                        alert('操作执行失败: ' + error.message);
                    }
                }
                e.target.value = '';
            };
            markMenu.appendChild(select);
        });
    
        document.body.appendChild(markMenu);
    
        // 点击其他地方关闭菜单
        document.addEventListener('click', this.closeMarkMenu);
    },
    
    closeMarkMenu: function(event) {
        if (!event.target.closest('.mark-menu') && event.target.id !== 'markSelectedChats') {
            const menu = document.querySelector('.mark-menu');
            if (menu) menu.remove();
            document.removeEventListener('click', ContactFunctions.closeMarkMenu);
        }
    },

    muteChats: function(chatIds) {
        const duration = prompt('请输入静音时长（秒），默认为2592000秒（30天）:', '2592000');
        chatIds.forEach(id => WPP.chat.mute(id, { duration: parseInt(duration) || 2592000 }));
    },

    addLabelToChats: async function(chatIds) {
        try {
            const allLabels = await WPP.labels.getAllLabels();
            const labelOptions = allLabels.map(label => `${label.id}: ${label.name}`).join('\n');
            const input = prompt(`请输入要添加的标签ID或新标签名称:\n现有标签:\n${labelOptions}`);
            
            if (!input) return;
    
            let labelId;
            if (input.match(/^\d+$/)) {
                // 如果输入的是数字，认为是现有标签ID
                labelId = input;
            } else {
                // 如果输入的是文本，创建新标签
                const newLabel = await WPP.labels.addNewLabel(input);
                labelId = newLabel.id;
            }
    
            await WPP.labels.addOrRemoveLabels(
                chatIds,
                [{labelId: labelId, type: 'add'}]
            );
            
            alert('标签添加成功');
        } catch (error) {
            console.error('添加标签失败:', error);
            alert('添加标签失败: ' + error.message);
        }
    },
    
    removeLabelFromChats: async function(chatIds) {
        try {
            const allLabels = await WPP.labels.getAllLabels();
            const labelOptions = allLabels.map(label => `${label.id}: ${label.name}`).join('\n');
            const labelId = prompt(`请输入要移除的标签ID:\n${labelOptions}`);
            
            if (!labelId) return;
    
            await WPP.labels.addOrRemoveLabels(
                chatIds,
                [{labelId: labelId, type: 'remove'}]
            );
            
            alert('标签移除成功');
        } catch (error) {
            console.error('移除标签失败:', error);
            alert('移除标签失败: ' + error.message);
        }
    },

    displayLabels: function(labels) {
        this.initializeTable('labels'); // 使用initializeTable来设置表头
        const tbody = document.querySelector('#chatList tbody');
        
        labels.forEach(label => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><input type="checkbox" value="${label.id}"></td>
                <td>${label.name}</td>
                <td>${label.id}</td>
                <td style="background-color: ${label.hexColor || '#FFFFFF'}"></td>
                <td>${label.count || 0}</td>
                <td>${label.colorIndex !== undefined ? label.colorIndex : 'N/A'}</td>
                <td>
                    <button class="editLabel" data-id="${label.id}" data-name="${label.name}">编辑</button>
                    <button class="deleteLabel" data-id="${label.id}">删除</button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        // 更新UI元素的可见性
        const typeHeader = document.getElementById('typeHeader');
        const operationHeader = document.getElementById('operationHeader');
        const markSelectedChats = document.getElementById('markSelectedChats');

        if (typeHeader) typeHeader.style.display = 'none';
        if (operationHeader) operationHeader.style.display = '';
        if (markSelectedChats) markSelectedChats.style.display = 'none';

        // 显示添加新标签按钮
        const addLabelButton = document.getElementById('addNewLabelButton') || document.createElement('button');
        addLabelButton.id = 'addNewLabelButton';
        addLabelButton.textContent = '添加新标签';
        addLabelButton.onclick = this.addNewLabel;
        document.getElementById('contactFunctions').appendChild(addLabelButton);
    },
    
    editLabel: async function(labelId, currentName) {
        const newName = prompt('请输入新的标签名称:', currentName);
        if (newName && newName !== currentName) {
            const colorInput = prompt('请输入新的颜色代码 (可选，例如 #dfaef0):', '');
            try {
                if (colorInput) {
                    await WPP.labels.editLabel(labelId, { labelName: newName, labelColor: colorInput });
                } else {
                    await WPP.labels.editLabel(labelId, { labelName: newName });
                }
                alert('标签编辑成功');
                this.refreshLabelList();
            } catch (error) {
                console.error('编辑标签失败:', error);
                alert('编辑标签失败: ' + error.message);
            }
        }
    },
    
    deleteLabel: async function(labelId) {
        if (confirm('确定要删除这个标签吗？')) {
            try {
                await WPP.labels.deleteLabel(labelId);
                alert('标签删除成功');
                this.refreshLabelList();
            } catch (error) {
                console.error('删除标签失败:', error);
                alert('删除标签失败: ' + error.message);
            }
        }
    },
    
    addNewLabel: async function() {
        const name = prompt('请输入新标签名称:');
        if (name) {
            const color = prompt('请输入标签颜色 (可选，例如 #dfaef0):');
            try {
                if (color) {
                    await WPP.labels.addNewLabel(name, { labelColor: color });
                } else {
                    await WPP.labels.addNewLabel(name);
                }
                alert('新标签添加成功');
                ContactFunctions.refreshLabelList();
            } catch (error) {
                console.error('添加新标签失败:', error);
                alert('添加新标签失败: ' + error.message);
            }
        }
    },
    
    refreshLabelList: async function() {
        try {
            const allLabels = await WPP.labels.getAllLabels();
            this.displayLabels(allLabels);
        } catch (error) {
            console.error('刷新标签列表失败:', error);
            alert('刷新标签列表失败: ' + error.message);
        }
    },

    showGroupManagementWindow: function(groupIds, action) {
        const modalId = `groupManagement${action.charAt(0).toUpperCase() + action.slice(1)}Modal`;
        let modal = document.getElementById(modalId);
        if (modal) {
            modal.remove();
        }
        modal = document.createElement('div');
        modal.id = modalId;
        modal.className = 'group-management-modal';
        modal.innerHTML = `
            <div class="group-management-modal-content">
                <button class="close-button">&times;</button>
                <h2>${this.getActionTitle(action)} <span>(${groupIds.length} 个群组)</span></h2>
                <div class="input-container">
                    <textarea id="membersList" rows="5" placeholder="请输入成员手机号码或ID，每行一个或用逗号分隔"></textarea>
                </div>
                <div class="checkbox-group" style="margin-top:8px;">
                    <input type="checkbox" id="addToAddressBookFirst" />
                    <label for="addToAddressBookFirst">先添加到通讯录</label>
                </div>
                <div class="button-container">
                    <button id="submitAction" class="primary-button">确定</button>
                    <button id="cancelAction" class="secondary-button">取消</button>
                </div>
                <div class="checkbox-group" style="margin-top:8px;">
                    <input type="checkbox" id="preferLid" />
                    <label for="preferLid">优先使用LID</label>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
    
        document.querySelector('.close-button').onclick = () => modal.remove();
        document.getElementById('cancelAction').onclick = () => modal.remove();
    
        document.getElementById('submitAction').onclick = () => {
            const input = document.getElementById('membersList').value;
            const members = this.parseMembers(input);
    
            if (members.length === 0) {
                alert('请输入有效的成员列表');
                return;
            }
    
            if (action === 'remove') {
                this.searchAndRemoveMembers(groupIds, members).then(results => {
                    alert(results.join('\n'));
                    modal.remove();
                }).catch(error => {
                    console.error('移除成员操作失败:', error);
                    alert('移除成员操作失败: ' + error.message);
                });
            } else {
                // 处理其他操作（如添加、升级为管理员等）
                this.processGroupAction(groupIds, action);
            }
        };
    
        // 显示模态窗口
        modal.style.display = 'flex';
    },
    
    getActionTitle: function(action) {
        const titles = {
            'add': '添加成员',
            'promote': '设为管理员',
            'demote': '降为普通成员',
            'remove': '移除成员'
        };
        return titles[action] || '群组操作';
    },

    processGroupAction: async function(groupIds, action) {
        const input = document.getElementById('membersList').value;
        const members = this.parseMembers(input);
    
        if (members.length === 0) {
            alert('请输入有效的成员列表');
            return;
        }
    
        // 显示解析后的成员列表供用户确认
        const confirmMessage = `即将对以下 ${members.length} 个成员执行 ${this.getActionTitle(action)} 操作:\n\n${members.join('\n')}\n\n是否继续？`;
        if (!confirm(confirmMessage)) {
            return;
        }
    
        const results = {};
        const preferLid = !!document.getElementById('preferLid')?.checked;
        const mapIdsForAction = async (ids) => preferLid ? await this.resolveIdsToLids(ids) : ids;
        const addToAddressBookFirst = !!document.getElementById('addToAddressBookFirst')?.checked;
        if (action === 'add' && addToAddressBookFirst) {
            try {
                await this.ensureContactsSaved(members);
            } catch (e) {
                console.warn('批量保存通讯录失败（将继续尝试加群）：', e);
            }
        }
        for (const groupId of groupIds) {
            try {
                let result;
                switch(action) {
                    case 'add':
                        try {
                            result = await WPP.group.addParticipants(groupId, await mapIdsForAction(members));
                        } catch (e1) {
                            if (!preferLid) {
                                // 回退尝试：转换为LID
                                result = await WPP.group.addParticipants(groupId, await this.resolveIdsToLids(members));
                            } else {
                                throw e1;
                            }
                        }
                        break;
                    case 'promote':
                        try {
                            result = await WPP.group.promoteParticipants(groupId, await mapIdsForAction(members));
                        } catch (e2) {
                            if (!preferLid) {
                                result = await WPP.group.promoteParticipants(groupId, await this.resolveIdsToLids(members));
                            } else {
                                throw e2;
                            }
                        }
                        break;
                    case 'demote':
                        try {
                            result = await WPP.group.demoteParticipants(groupId, await mapIdsForAction(members));
                        } catch (e3) {
                            if (!preferLid) {
                                result = await WPP.group.demoteParticipants(groupId, await this.resolveIdsToLids(members));
                            } else {
                                throw e3;
                            }
                        }
                        break;
                    case 'remove':
                        try {
                            result = await WPP.group.removeParticipants(groupId, await mapIdsForAction(members));
                        } catch (e4) {
                            if (!preferLid) {
                                result = await WPP.group.removeParticipants(groupId, await this.resolveIdsToLids(members));
                            } else {
                                throw e4;
                            }
                        }
                        break;
                }
                results[groupId] = result;
            } catch (error) {
                console.error(`操作失败 (群组 ${groupId}):`, error);
                results[groupId] = { error: error.message };
            }
        }
    
        this.displayActionResult(results, action);
        document.querySelector('.group-management-modal').remove();
    },

    async getAllGroupMembers(groupIds) {
        const allMembers = {};
        await Promise.all(groupIds.map(async (groupId) => {
            try {
                let participants = [];
                try {
                    participants = await WPP.group.getParticipants(groupId);
                } catch (e1) {
                    try {
                        participants = await WPP.community.getParticipants(groupId);
                    } catch (e2) {
                        participants = [];
                    }
                }
                const toDigits = (id) => {
                    if (!id) return '';
                    let s = (typeof id === 'string') ? id : (id._serialized || id.user || '');
                    if (!s) return '';
                    const atIdx = s.indexOf('@');
                    if (atIdx >= 0) s = s.slice(0, atIdx);
                    const colonIdx = s.indexOf(':');
                    if (colonIdx >= 0) s = s.slice(0, colonIdx);
                    return s.replace(/\D/g, '');
                };
                allMembers[groupId] = participants.map(p => ({
                    jid: (p.id && (p.id._serialized || p.id)) || '',
                    digits: toDigits(p.id),
                    isAdmin: p.isAdmin
                }));
            } catch (error) {
                console.error(`获取群组 ${groupId} 成员失败:`, error);
                allMembers[groupId] = [];
            }
        }));
        return allMembers;
    },

    async searchAndRemoveMembers(groupIds, membersToRemove) {
        const allMembers = await this.getAllGroupMembers(groupIds);
        const results = [];
        const preferLid = !!document.getElementById('preferLid')?.checked;
        // 直接根据原始输入计算数字位，避免因地区假设导致偏差
        const inputDigits = membersToRemove.map(v => this.cleanToComparableDigits(v)).filter(Boolean);

        for (const groupId of groupIds) {
            const groupMembers = allMembers[groupId] || [];
            const jidsToRemove = [];
            const pushUnique = (jid) => { if (jid && !jidsToRemove.includes(jid)) jidsToRemove.push(jid); };
            // 宽松匹配：相等 或 末尾匹配（处理含国家码/设备后缀差异）
            for (const member of groupMembers) {
                const md = member.digits || '';
                if (!md) continue;
                const hit = inputDigits.some(d => d === md || md.endsWith(d) || d.endsWith(md));
                if (hit) pushUnique(member.jid);
            }

            if (jidsToRemove.length > 0) {
                try {
                    try {
                        const firstIds = preferLid ? await this.resolveIdsToLids(jidsToRemove) : jidsToRemove;
                        await this.removeMembersWithRetry(groupId, firstIds);
                    } catch (e) {
                        if (!preferLid) {
                            // 兜底：把这些JID转换为LID再尝试
                            const lidIds = await this.resolveIdsToLids(jidsToRemove);
                            await this.removeMembersWithRetry(groupId, lidIds);
                        } else {
                            throw e;
                        }
                    }
                    results.push(`从群组 ${groupId} 中移除了 ${jidsToRemove.length} 个成员`);
                } catch (error) {
                    results.push(`从群组 ${groupId} 移除成员失败: ${error.message}`);
                }
            } else {
                results.push(`群组 ${groupId} 中没有找到需要移除的成员`);
            }
        }

        WA_JS_Panel.showToast(results.join('\n'));
        return results;
    },
    
    compareMemberIds: function(id1, id2) {
        // 移除所有非数字字符
        const cleanId1 = id1.replace(/\D/g, '');
        const cleanId2 = id2.replace(/\D/g, '');
    
        // 比较清理后的 ID
        return cleanId1 === cleanId2 || cleanId1.endsWith(cleanId2) || cleanId2.endsWith(cleanId1);
    },
    
    async removeMembersWithRetry(groupId, membersToRemove, maxRetries = 3) {
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                await WPP.group.removeParticipants(groupId, membersToRemove);
                return;
            } catch (error) {
                console.error(`移除群组 ${groupId} 成员失败 (尝试 ${attempt}/${maxRetries}):`, error);
                if (attempt === maxRetries) throw error;
                await new Promise(resolve => setTimeout(resolve, 3000)); // 3秒后重试
            }
        }
    },  

    parseMembers: function(input) {
        // 尝试解析为 JSON
        try {
            const parsed = JSON.parse(input);
            if (Array.isArray(parsed)) {
                return parsed.map(this.formatMember);
            }
        } catch (e) {
            // 不是 JSON，继续处理
        }
    
        // 分割输入（按换行或逗号）
        const members = input.split(/[\n,]+/);
    
        // 处理每个成员 ID
        return members.map(this.formatMember).filter(Boolean);
    },
    
    formatMember: function(member) {
        member = member.trim();
    
        // 如果已经是有效的 JID 格式（@c.us 或 @lid），直接返回
        if (member.endsWith('@c.us') || member.endsWith('@lid')) {
            return member;
        }
    
        // 移除所有非数字字符
        const cleanNumber = member.replace(/\D/g, '');
    
        // 如果是 15 位数字，认为是 @lid（LID）
        if (cleanNumber.length === 15) {
            return `${cleanNumber}@lid`;
        }
    
        // 处理其他情况（假设是手机号码）
        if (cleanNumber.length > 0) {
            // 如果号码长度小于等于 10，假设是没有国际区号的美国号码
            if (cleanNumber.length <= 10) {
                return `1${cleanNumber.padStart(10, '0')}@c.us`;
            }
            // 其他情况直接添加 @c.us 后缀
            return `${cleanNumber}@c.us`;
        }
    
        // 如果处理后的成员 ID 为空，返回 null
        return null;
    },

    displayActionResult: function(results, action) {
        let message = `${this.getActionTitle(action)}操作结果:\n\n`;
        for (const [groupId, result] of Object.entries(results)) {
            message += `群组 ${groupId}:\n`;
            if (result === undefined) {
                message += `  操作完成 (无详细结果)\n`;
            } else if (result.error) {
                message += `  操作失败: ${result.error}\n`;
            } else if (typeof result === 'object') {
                for (const [memberId, status] of Object.entries(result)) {
                    message += `  ${memberId}: ${this.getStatusMessage(status)}\n`;
                }
            } else {
                message += `  操作结果: ${JSON.stringify(result)}\n`;
            }
            message += '\n';
        }
        alert(message);
    },
    
    getStatusMessage: function(status) {
        if (!status) return '未知状态';
        if (typeof status === 'string') return status;
        if (status.code === 200) return '操作成功';
        if (status.code === 403) return `失败: ${status.message || '未知原因'}`;
        if (status.code) return `失败 (代码: ${status.code})`;
        return JSON.stringify(status);
    },

    showGroupSettingsWindow: function(groupIds) {
        try {
            const modalId = 'groupSettingsModal';
            let modal = document.getElementById(modalId);
            if (modal) {
                modal.remove();
            }
            modal = document.createElement('div');
            modal.id = modalId;
            modal.className = 'group-management-modal';
            modal.innerHTML = `
                <div class="group-management-modal-content">
                    <button id="closeGroupSettings" class="close-button">&times;</button>
                    <h2>群组设置 <span>(${groupIds.length} 个群组)</span></h2>
                    <div class="group-settings-tabs">
                        <button class="tab-button active" data-tab="basic">基本设置</button>
                        <button class="tab-button" data-tab="avatar">群头像</button>
                        <button class="tab-button" data-tab="property">群组属性</button>
                        <button class="tab-button" data-tab="invite">邀请链接</button>
                        <button class="tab-button" data-tab="memberRequests">成员申请</button>
                    </div>
                    <div class="tab-content" id="basicSettings">
                        <div class="input-group">
                            <label for="groupSubject">群组名称</label>
                            <input type="text" id="groupSubject" placeholder="输入新的群组名称">
                            <div class="checkbox-group">
                                <input type="checkbox" id="incrementGroupName">
                                <label for="incrementGroupName">递增群组名</label>
                            </div>
                        </div>
                        <div class="input-group">
                            <label for="groupDescription">群组描述</label>
                            <textarea id="groupDescription" placeholder="输入新的群组描述"></textarea>
                        </div>
                        <button id="updateBasicSettings" class="primary-button">更新基本设置</button>
                    </div>
                    <div class="tab-content" id="avatarSettings" style="display:none;">
                        <div id="avatarPreview"></div>
                        <div class="button-group">
                            <label for="avatarUpload" class="file-upload-button">选择图片</label>
                            <input type="file" id="avatarUpload" accept="image/*" style="display:none;">
                            <button id="uploadAvatar" class="primary-button">上传头像</button>
                            <button id="removeAvatar" class="secondary-button">移除头像</button>
                        </div>
                    </div>
                    <div class="tab-content" id="propertySettings" style="display:none;">
                        <div class="checkbox-group">
                            <input type="checkbox" id="onlyAdminsSend">
                            <label for="onlyAdminsSend">仅管理员可发送消息</label>
                        </div>
                        <div class="checkbox-group">
                            <input type="checkbox" id="enableTempMessages">
                            <label for="enableTempMessages">启用临时消息</label>
                        </div>
                        <div class="input-group" id="tempMessagesDurationGroup" style="display:none;">
                            <label for="tempMessagesDuration">临时消息持续时间（小时）</label>
                            <input type="number" id="tempMessagesDuration" min="1" max="168" value="24">
                        </div>
                        <div class="checkbox-group">
                            <input type="checkbox" id="onlyAdminsEditProps">
                            <label for="onlyAdminsEditProps">仅管理员可编辑群组属性</label>
                        </div>
                        <button id="updateGroupProperties" class="primary-button">更新群组属性</button>
                    </div>
                    <div class="tab-content" id="inviteSettings" style="display:none;">
                        <button id="getInviteLink" class="primary-button">获取群组链接</button>
                        <button id="resetInviteCode" class="secondary-button">重置邀请码</button>
                        <div id="inviteLinkDisplay" style="display:none;">
                            <textarea id="inviteLinkInput" readonly style="width: 100%; height: 100px;"></textarea>
                            <button id="copyInviteLink" class="primary-button">复制链接</button>
                        </div>
                    </div>
                    <div class="tab-content" id="memberRequestsSettings" style="display:none;">
                        <div id="memberRequestsContainer"></div>
                        <div class="button-group">
                            <button id="approveSelectedMembers" class="primary-button">批准选中成员</button>
                            <button id="rejectSelectedMembers" class="secondary-button">拒绝选中成员</button>
                        </div>
                    </div>
                    <div class="delay-settings">
                        <label for="operationDelay">操作延迟（毫秒）</label>
                        <input type="number" id="operationDelay" min="0" value="1500">
                    </div>
                    <button id="closeGroupSettings" class="close-button">关闭</button>
                </div>
            `;
            document.body.appendChild(modal);

            // 读取数据库中的延迟值并设置
            (async () => {
                if (this.IDBHelper && this.IDBHelper.get) {
                    try {
                        const data = await this.IDBHelper.get('chatData', 'groupOperationDelay');
                        const delayInput = modal.querySelector('#operationDelay');
                        if (data && typeof data.value === 'number') {
                            delayInput.value = data.value;
                        } else {
                            delayInput.value = 1500;
                        }
                    } catch (e) {
                        // 失败时使用默认值
                        const delayInput = modal.querySelector('#operationDelay');
                        delayInput.value = 1500;
                    }
                }
            })();

            // 监听延迟输入变化并保存到数据库
            setTimeout(() => {
                const delayInput = modal.querySelector('#operationDelay');
                if (delayInput) {
                    delayInput.addEventListener('change', async (e) => {
                        const value = parseInt(e.target.value) || 1500;
                        if (this.IDBHelper && this.IDBHelper.save) {
                            await this.IDBHelper.save('chatData', { id: 'groupOperationDelay', value });
                        }
                    });
                }
            }, 0);

            // 添加事件监听器
            this.addGroupSettingsEventListeners(modal, groupIds);
            this.loadMembershipRequests(groupIds);

            // 设置默认值
            this.setDefaultGroupProperties(groupIds[0]);

            // 确保模态窗口可见
            modal.style.display = 'flex';
        } catch (error) {
            console.error('Error showing group settings window:', error);
            alert('显示群组设置窗口时出错：' + error.message);
        }
    },

    setDefaultGroupProperties: async function(groupId) {
        try {
            const chat = await WPP.chat.get(groupId);
            document.getElementById('onlyAdminsSend').checked = chat.groupMetadata.announce;
            document.getElementById('onlyAdminsSend').defaultChecked = chat.groupMetadata.announce;
            
            document.getElementById('enableTempMessages').checked = chat.groupMetadata.ephemeralDuration !== 0;
            document.getElementById('enableTempMessages').defaultChecked = chat.groupMetadata.ephemeralDuration !== 0;
            
            document.getElementById('tempMessagesDuration').value = chat.groupMetadata.ephemeralDuration / 3600 || 24;
            document.getElementById('tempMessagesDuration').defaultValue = chat.groupMetadata.ephemeralDuration / 3600 || 24;
            
            document.getElementById('onlyAdminsEditProps').checked = chat.groupMetadata.restrict;
            document.getElementById('onlyAdminsEditProps').defaultChecked = chat.groupMetadata.restrict;
            
            // 显示或隐藏临时消息持续时间输入框
            document.getElementById('tempMessagesDurationGroup').style.display = 
                chat.groupMetadata.ephemeralDuration !== 0 ? 'block' : 'none';
        } catch (error) {
            console.error('获取群组属性失败:', error);
        }
    },

    addGroupSettingsEventListeners: function(modal, groupIds) {
        // 标签切换
        modal.querySelectorAll('.tab-button').forEach(button => {
            button.addEventListener('click', (e) => {
                // 移除所有标签的激活状态
                modal.querySelectorAll('.tab-button').forEach(btn => btn.classList.remove('active'));
                // 激活当前点击的标签
                e.target.classList.add('active');
    
                // 隐藏所有内容
                modal.querySelectorAll('.tab-content').forEach(content => {
                    content.style.display = 'none';
                });
    
                // 显示对应的内容
                const tabId = e.target.getAttribute('data-tab') + 'Settings';
                const tabContent = modal.querySelector('#' + tabId);
                if (tabContent) {
                    tabContent.style.display = 'block';
                }
            });
        });
    
        // 初始化显示第一个标签的内容
        const firstTabButton = modal.querySelector('.tab-button');
        if (firstTabButton) {
            firstTabButton.click();
        }

        // 基本设置
        modal.querySelector('#updateBasicSettings').addEventListener('click', () => this.updateBasicSettings(groupIds));

        // 头像设置
        const avatarUpload = modal.querySelector('#avatarUpload');
        const avatarPreview = modal.querySelector('#avatarPreview');
        avatarUpload.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    avatarPreview.innerHTML = `<img src="${e.target.result}" alt="群头像预览">`;
                };
                reader.readAsDataURL(file);
            }
        });
        modal.querySelector('#uploadAvatar').addEventListener('click', () => this.uploadGroupAvatar(groupIds));
        modal.querySelector('#removeAvatar').addEventListener('click', () => this.removeGroupAvatar(groupIds));

        // 群组属性
        const enableTempMessages = modal.querySelector('#enableTempMessages');
        const tempMessagesDurationGroup = modal.querySelector('#tempMessagesDurationGroup');
        enableTempMessages.addEventListener('change', (e) => {
            tempMessagesDurationGroup.style.display = e.target.checked ? 'block' : 'none';
        });
        modal.querySelector('#updateGroupProperties').addEventListener('click', () => this.updateGroupProperties(groupIds));

        // 邀请链接
        modal.querySelector('#getInviteLink').addEventListener('click', () => this.getInviteLink(groupIds));
        modal.querySelector('#resetInviteCode').addEventListener('click', () => this.resetInviteCode(groupIds));
        modal.querySelector('#copyInviteLink').addEventListener('click', this.copyInviteLink);

        // 批准选中成员
        modal.querySelector('#approveSelectedMembers').addEventListener('click', () => this.handleMemberRequests(groupIds, 'approve'));

        // 拒绝选中成员
        modal.querySelector('#rejectSelectedMembers').addEventListener('click', () => this.handleMemberRequests(groupIds, 'reject'));

        // 关闭按钮
        const closeButtons = modal.querySelectorAll('.close-button');
        closeButtons.forEach(button => {
            button.addEventListener('click', () => {
                modal.remove();
                console.log('Modal closed');
            });
        });
    
        // 点击模态窗口外部关闭
        modal.addEventListener('click', (event) => {
            if (event.target === modal) {
                modal.remove();
                console.log('Modal closed by clicking outside');
            }
        });
    },

    updateBasicSettings: async function(groupIds) {
        const newSubject = document.getElementById('groupSubject').value.trim();
        const newDescription = document.getElementById('groupDescription').value.trim();
        const incrementGroupName = document.getElementById('incrementGroupName').checked;
        // 读取数据库中的延迟值，优先用输入框的
        let delay = parseInt(document.getElementById('operationDelay').value);
        if (!delay || isNaN(delay)) delay = 1500;
    
        if (!newSubject && !newDescription) {
            WA_JS_Panel.showToast('请至少输入新的群组名称或描述。');
            return;
        }
    
        const updateButton = document.getElementById('updateBasicSettings');
        const originalText = updateButton.textContent;
        updateButton.textContent = '更新中...';
        updateButton.disabled = true;
    
        const results = [];
        let baseSubject = newSubject;
        let startNumber = 1;
    
        if (incrementGroupName && newSubject) {
            const match = newSubject.match(/^(.*?)(\d+)$/);
            if (match) {
                baseSubject = match[1];
                startNumber = parseInt(match[2]);
            }
        }
    
        for (let i = 0; i < groupIds.length; i++) {
            const groupId = groupIds[i];
            try {
                if (groupIds.length > 1) {
                    WA_JS_Panel.showToast(`正在更新第${i+1}个群组/共${groupIds.length}...`, 1000);
                }
                if (newSubject) {
                    let subjectToSet = newSubject;
                    if (incrementGroupName) {
                        subjectToSet = `${baseSubject}${startNumber + i}`;
                    }
                    await this.setSubjectWithRetry(groupId, subjectToSet, { retries: 4 });
                    results.push(`群组 ${groupId} 名称已更新为: ${subjectToSet}`);
                }

                if (newDescription) {
                    await this.setDescriptionWithRetry(groupId, newDescription, { retries: 3 });
                    results.push(`群组 ${groupId} 描述已更新`);
                }

                await this.delay(delay);
            } catch (error) {
                console.error(`更新群组 ${groupId} 基本信息失败:`, error);
                results.push(`更新群组 ${groupId} 失败: ${error.message}`);
            }
        }
    
        updateButton.textContent = originalText;
        updateButton.disabled = false;
    
        WA_JS_Panel.showToast(results.join('\n'));
        console.log('基本设置更新结果:', results);
    },

    uploadGroupAvatar: async function(groupIds) {
        const avatarUpload = document.getElementById('avatarUpload');
        const file = avatarUpload.files[0];
        // 读取数据库中的延迟值，优先用输入框的
        let delay = parseInt(document.getElementById('operationDelay').value);
        if (!delay || isNaN(delay)) delay = 1500;
        if (file) {
            try {
                const reader = new FileReader();
                reader.onload = async (e) => {
                    const base64Image = e.target.result;
                    for (const groupId of groupIds) {
                        await WPP.group.setIcon(groupId, base64Image);
                    }
                    if (typeof WA_JS_Panel !== 'undefined' && typeof WA_JS_Panel.showToast === 'function') {
                        WA_JS_Panel.showToast('群头像已更新');
                    } else {
                        alert('群头像已更新');
                    }
                };
                reader.readAsDataURL(file);
            } catch (error) {
                console.error('上传群头像失败:', error);
                if (typeof WA_JS_Panel !== 'undefined' && typeof WA_JS_Panel.showToast === 'function') {
                    WA_JS_Panel.showToast('上传群头像失败: ' + error.message);
                } else {
                    alert('上传群头像失败: ' + error.message);
                }
            }
        } else {
            if (typeof WA_JS_Panel !== 'undefined' && typeof WA_JS_Panel.showToast === 'function') {
                WA_JS_Panel.showToast('请先选择一张图片');
            } else {
                alert('请先选择一张图片');
            }
        }
    },

    removeGroupAvatar: async function(groupIds) {
        // 读取数据库中的延迟值，优先用输入框的
        let delay = parseInt(document.getElementById('operationDelay').value);
        if (!delay || isNaN(delay)) delay = 1500;
        try {
            for (const groupId of groupIds) {
                await WPP.group.removeIcon(groupId);
                await this.delay(delay);
            }
            document.getElementById('avatarPreview').innerHTML = '';
            document.getElementById('avatarUpload').value = '';
            if (typeof WA_JS_Panel !== 'undefined' && typeof WA_JS_Panel.showToast === 'function') {
                WA_JS_Panel.showToast('群头像已移除');
            } else {
                alert('群头像已移除');
            }
        } catch (error) {
            console.error('移除群头像失败:', error);
            if (typeof WA_JS_Panel !== 'undefined' && typeof WA_JS_Panel.showToast === 'function') {
                WA_JS_Panel.showToast('移除群头像失败: ' + error.message);
            } else {
                alert('移除群头像失败: ' + error.message);
            }
        }
    },

    updateGroupProperties: async function(groupIds) {
        const onlyAdminsSend = document.getElementById('onlyAdminsSend');
        const enableTempMessages = document.getElementById('enableTempMessages');
        const tempMessagesDuration = document.getElementById('tempMessagesDuration');
        const onlyAdminsEditProps = document.getElementById('onlyAdminsEditProps');
        // 读取数据库中的延迟值，优先用输入框的
        let delay = parseInt(document.getElementById('operationDelay').value);
        if (!delay || isNaN(delay)) delay = 1500;
    
        try {
            for (let i = 0; i < groupIds.length; i++) {
                const groupId = groupIds[i];
                if (groupIds.length > 1) {
                    WA_JS_Panel.showToast(`正在更新第${i+1}个群组/共${groupIds.length}...`, 1000);
                }
                if (onlyAdminsSend.checked !== onlyAdminsSend.defaultChecked) {
                    await this.setGroupPropertyWithRetry(groupId, 'announcement', onlyAdminsSend.checked, { retries: 4 });
                    await this.delay(delay);
                }

                if (enableTempMessages.checked !== enableTempMessages.defaultChecked ||
                    (enableTempMessages.checked && tempMessagesDuration.value !== tempMessagesDuration.defaultValue)) {
                    const duration = enableTempMessages.checked ? parseInt(tempMessagesDuration.value) * 3600 : 0;
                    await this.setGroupPropertyWithRetry(groupId, 'ephemeral', duration, { retries: 4 });
                    await this.delay(delay);
                }

                if (onlyAdminsEditProps.checked !== onlyAdminsEditProps.defaultChecked) {
                    await this.setGroupPropertyWithRetry(groupId, 'restrict', onlyAdminsEditProps.checked, { retries: 4 });
                    await this.delay(delay);
                }
            }
            if (typeof WA_JS_Panel !== 'undefined' && typeof WA_JS_Panel.showToast === 'function') {
                WA_JS_Panel.showToast('群组属性已更新');
            } else {
                alert('群组属性已更新');
            }
    
            // 更新默认值，以便下次比较
            onlyAdminsSend.defaultChecked = onlyAdminsSend.checked;
            enableTempMessages.defaultChecked = enableTempMessages.checked;
            tempMessagesDuration.defaultValue = tempMessagesDuration.value;
            onlyAdminsEditProps.defaultChecked = onlyAdminsEditProps.checked;
        } catch (error) {
            console.error('更新群组属性失败:', error);
            if (typeof WA_JS_Panel !== 'undefined' && typeof WA_JS_Panel.showToast === 'function') {
                WA_JS_Panel.showToast('更新群组属性失败: ' + error.message);
            } else {
                alert('更新群组属性失败: ' + error.message);
            }
        }
    },

    delay: function(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    },

    // ===== 重试与校验工具 =====
    getOperationDelayMs: function() {
        const el = document.getElementById('operationDelay');
        const v = el ? parseInt(el.value) : 1500;
        return (!v || isNaN(v)) ? 1500 : v;
    },

    retryWithBackoff: async function(fn, options = {}) {
        const retries = typeof options.retries === 'number' ? options.retries : 3;
        const factor = options.factor || 2;
        const maxDelay = options.maxDelay || 5000;
        const jitter = options.jitter !== false; // 默认开启抖动
        const base = options.baseDelay || Math.max(500, Math.min(3000, this.getOperationDelayMs()));
        let lastErr;
        for (let attempt = 1; attempt <= retries; attempt++) {
            try {
                return await fn(attempt);
            } catch (err) {
                lastErr = err;
                if (attempt === retries) break;
                const wait = Math.min(base * Math.pow(factor, attempt - 1), maxDelay);
                const waitWithJitter = jitter ? Math.floor(wait * (0.75 + Math.random() * 0.5)) : wait;
                await this.delay(waitWithJitter);
            }
        }
        throw lastErr;
    },

    setGroupPropertyWithRetry: async function(groupId, prop, value, options = {}) {
        const verify = async () => {
            try {
                const chat = await WPP.chat.get(groupId);
                const gm = chat && chat.groupMetadata ? chat.groupMetadata : {};
                if (prop === 'announcement') return !!gm.announce === !!value;
                if (prop === 'ephemeral') return (gm.ephemeralDuration || 0) === (value || 0);
                if (prop === 'restrict') return !!gm.restrict === !!value;
                return true;
            } catch (e) {
                return false;
            }
        };

        return await this.retryWithBackoff(async () => {
            await WPP.group.setProperty(groupId, prop, value);
            await this.delay(Math.min(this.getOperationDelayMs(), 2000));
            const ok = await verify();
            if (!ok) throw new Error(`验证失败: ${prop}`);
            return true;
        }, options);
    },

    setSubjectWithRetry: async function(groupId, subject, options = {}) {
        const verify = async () => {
            try {
                const chat = await WPP.chat.get(groupId);
                const name = (chat && (chat.name || chat.formattedTitle)) || '';
                return String(name).trim() === String(subject).trim();
            } catch (e) {
                return false;
            }
        };

        return await this.retryWithBackoff(async () => {
            await WPP.group.setSubject(groupId, subject);
            await this.delay(Math.min(this.getOperationDelayMs(), 2000));
            const ok = await verify();
            if (!ok) throw new Error('验证失败: subject');
            return true;
        }, options);
    },

    setDescriptionWithRetry: async function(groupId, description, options = {}) {
        // 部分环境下描述读取不稳定，采用“能读则校验，读不到也不阻塞”的策略
        const tryVerify = async () => {
            try {
                const chat = await WPP.chat.get(groupId);
                const descObj = chat && chat.groupMetadata && chat.groupMetadata.desc;
                const descText = typeof descObj === 'string' ? descObj : (descObj && (descObj.text || descObj.desc || ''));
                if (typeof descText === 'string') {
                    return descText.trim() === String(description).trim();
                }
                return true; // 无法读取则不阻塞
            } catch (e) {
                return true; // 读取失败时不强制阻塞
            }
        };

        return await this.retryWithBackoff(async () => {
            await WPP.group.setDescription(groupId, description);
            await this.delay(Math.min(this.getOperationDelayMs(), 2000));
            const ok = await tryVerify();
            if (!ok) throw new Error('验证失败: description');
            return true;
        }, options);
    },

    resetInviteCode: async function(groupIds) {
        const maxRetries = 3;
        // 读取数据库中的延迟值，优先用输入框的
        let retryDelay = parseInt(document.getElementById('operationDelay').value);
        if (!retryDelay || isNaN(retryDelay)) retryDelay = 1500;
        try {
            const results = [];
            for (const groupId of groupIds) {
                let retries = 0;
                while (retries < maxRetries) {
                    try {
                        const code = await WPP.group.revokeInviteCode(groupId);
                        results.push({ groupId, link: `https://chat.whatsapp.com/${code}` });
                        break;
                    } catch (error) {
                        retries++;
                        if (retries === maxRetries) {
                            console.error(`重置群组 ${groupId} 邀请码失败:`, error);
                            results.push({ groupId, error: error.message });
                        } else {
                            console.log(`重置群组 ${groupId} 邀请码失败，正在重试 (${retries}/${maxRetries})`);
                            await this.delay(retryDelay);
                        }
                    }
                }
            }
            this.displayInviteLinks(results);
        } catch (error) {
            console.error('重置邀请码失败:', error);
            alert('重置邀请码失败: ' + error.message);
        }
    },

    getInviteLink: async function(groupIds) {
        const maxRetries = 3;
        // 读取数据库中的延迟值，优先用输入框的
        let retryDelay = parseInt(document.getElementById('operationDelay').value);
        if (!retryDelay || isNaN(retryDelay)) retryDelay = 1500;
        try {
            const results = [];
            for (const groupId of groupIds) {
                let retries = 0;
                while (retries < maxRetries) {
                    try {
                        const code = await WPP.group.getInviteCode(groupId);
                        results.push({ groupId, link: `https://chat.whatsapp.com/${code}` });
                        break;
                    } catch (error) {
                        retries++;
                        if (retries === maxRetries) {
                            console.error(`获取群组 ${groupId} 链接失败:`, error);
                            results.push({ groupId, error: error.message });
                        } else {
                            console.log(`获取群组 ${groupId} 链接失败，正在重试 (${retries}/${maxRetries})`);
                            await this.delay(retryDelay);
                        }
                    }
                }
            }
            this.displayInviteLinks(results);
        } catch (error) {
            console.error('获取群组链接失败:', error);
            alert('获取群组链接失败: ' + error.message);
        }
    },

    displayInviteLinks: async function(results) {
        const inviteLinkDisplay = document.getElementById('inviteLinkDisplay');
        const inviteLinkInput = document.getElementById('inviteLinkInput');
        inviteLinkDisplay.style.display = 'block';
        
        let linksHtml = '';
        for (let i = 0; i < results.length; i++) {
            const result = results[i];
            let groupName = await this.getGroupName(result.groupId);
            let prefix = groupName || `群组 ${i + 1}`;
            
            if (result.link) {
                linksHtml += `${prefix}:    ${result.link}\n\n`;
            } else {
                linksHtml += `${prefix}:    获取失败 - ${result.error}\n\n`;
            }
        }
        
        inviteLinkInput.value = linksHtml.trim();
        inviteLinkInput.style.height = 'auto';
        inviteLinkInput.style.height = inviteLinkInput.scrollHeight + 'px';
    },

    getGroupName: async function(groupId) {
        try {
            // 优先通过联系人接口获取名称
            try {
                const contact = await WPP.contact.get(groupId);
                if (contact && (contact.name || contact.pushname)) {
                    return contact.name || contact.pushname || null;
                }
            } catch (e1) {
                // ignore and fallback below
            }

            // 回退到聊天接口
            try {
                const chat = await WPP.chat.get(groupId);
                return (chat && (chat.name || chat.formattedTitle)) || null;
            } catch (e2) {
                return null;
            }
        } catch (error) {
            console.error(`获取群组 ${groupId} 名称失败:`, error);
            return null;
        }
    },

    copyInviteLink: async function() {
        const inviteLinkInput = document.getElementById('inviteLinkInput');
        try {
            await navigator.clipboard.writeText(inviteLinkInput.value);
            alert('邀请链接已复制到剪贴板');
        } catch (err) {
            console.error('复制到剪贴板失败:', err);
            alert('复制到剪贴板失败，请手动复制');
        }
    },

    loadMembershipRequests: async function(groupIds) {
        const container = document.getElementById('memberRequestsContainer');
        container.innerHTML = ''; // 清空现有内容
    
        for (const groupId of groupIds) {
            if (!groupId) {
                console.error('无效的群组ID');
                continue;
            }
            try {
                const requests = await WPP.group.getMembershipRequests(groupId);
                const groupDiv = document.createElement('div');
                groupDiv.className = 'group-requests';
                groupDiv.innerHTML = `<h3>群组 ${groupId} 的申请</h3>`;
    
                if (requests.length === 0) {
                    groupDiv.innerHTML += '<p>暂无申请</p>';
                } else {
                    const requestList = document.createElement('ul');
                    requests.forEach(request => {
                        const li = document.createElement('li');
                        li.innerHTML = `
                            <input type="checkbox" value="${request.id._serialized}" data-group="${groupId}">
                            ${request.name || request.id.user} (${request.id._serialized})
                        `;
                        requestList.appendChild(li);
                    });
                    groupDiv.appendChild(requestList);
                }
    
                container.appendChild(groupDiv);
            } catch (error) {
                console.error(`获取群组 ${groupId} 的成员申请失败:`, error);
                const errorDiv = document.createElement('div');
                errorDiv.innerHTML = `<p>获取群组 ${groupId} 的成员申请失败: ${error.message}</p>`;
                container.appendChild(errorDiv);
            }
        }
    },

    handleMemberRequests: async function(groupIds, action) {
        const selectedMembers = document.querySelectorAll('#memberRequestsContainer input[type="checkbox"]:checked');
        if (selectedMembers.length === 0) {
            alert('请先选择成员');
            return;
        }
    
        const actionFunction = action === 'approve' ? WPP.group.approve : WPP.group.reject;
        const actionName = action === 'approve' ? '批准' : '拒绝';
        const delay = parseInt(document.getElementById('operationDelay').value) || 1000;
    
        for (const member of selectedMembers) {
            const groupId = member.dataset.group;
            const memberId = member.value;
            try {
                await actionFunction(groupId, memberId);
                await this.delay(delay);
                console.log(`已${actionName}成员 ${memberId} 加入群组 ${groupId}`);
            } catch (error) {
                console.error(`${actionName}成员 ${memberId} 加入群组 ${groupId} 失败:`, error);
                alert(`${actionName}成员 ${memberId} 失败: ${error.message}`);
            }
        }
    
        // 刷新成员申请列表
        this.loadMembershipRequests(groupIds);
    },

    showExportOptions: function(chatIds) {
        const modal = document.createElement('div');
        modal.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: white;
            padding: 20px;
            border-radius: 8px;
            box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
            z-index: 10000;
        `;
        modal.innerHTML = `
            <h3>选择要导出的成员类型</h3>
            <div>
                <input type="checkbox" id="exportCurrentMembers" checked>
                <label for="exportCurrentMembers">当前成员</label>
            </div>
            <div>
                <input type="checkbox" id="exportPastMembers" checked>
                <label for="exportPastMembers">过去成员</label>
            </div>
            <div>
                <input type="checkbox" id="exportAdmins" checked>
                <label for="exportAdmins">管理员</label>
            </div>
            <button id="startExport" style="margin-top: 10px;">开始导出</button>
        `;
        document.body.appendChild(modal);
    
        document.getElementById('startExport').onclick = () => {
            const options = {
                exportCurrentMembers: document.getElementById('exportCurrentMembers').checked,
                exportPastMembers: document.getElementById('exportPastMembers').checked,
                exportAdmins: document.getElementById('exportAdmins').checked
            };
            document.body.removeChild(modal);
            this.exportAllGroupMembers(chatIds, options);
        };
    },

    exportAllGroupMembers: async function(chatIds, options) {
        console.log('开始导出群组成员数据');
        let allMembersData = [];
    
        const processGroup = async (chatId) => {
            console.log(`处理群组: ${chatId}`);
            try {
                const chat = await WPP.chat.get(chatId);
                if (!chat || !chat.isGroup) {
                    console.log(`跳过非群组聊天: ${chatId}`);
                    return;
                }
    
                console.log(`获取群组 ${chatId} 的成员`);
                const [currentParticipants, pastParticipants] = await Promise.all([
                    options.exportCurrentMembers ? WPP.group.getParticipants(chatId) : [],
                    options.exportPastMembers ? WPP.group.getPastParticipants(chatId) : []
                ]);
    
                const processMembers = async (participants, memberType) => {
                    return Promise.all(participants.map(async (participant) => {
                        if (!options.exportAdmins && participant.isAdmin) {
                            return null;
                        }
                        const memberInfo = await this.getMemberInfoWithRetry(participant);
                        return {
                            groupName: chat.name,
                            groupId: chatId,
                            memberType,
                            ...memberInfo,
                            leaveTime: memberType === '过去成员' ? new Date(participant.leaveTs * 1000).toLocaleString() : '',
                            leaveReason: memberType === '过去成员' ? (participant.leaveReason || '未知') : ''
                        };
                    }));
                };
    
                const [currentMembersData, pastMembersData] = await Promise.all([
                    processMembers(currentParticipants, '当前成员'),
                    processMembers(pastParticipants, '过去成员')
                ]);
    
                return [...currentMembersData, ...pastMembersData].filter(member => member !== null);
            } catch (error) {
                console.error(`处理群组 ${chatId} 时发生错误:`, error);
                return [];
            }
        };
    
        try {
            const groupResults = await Promise.all(chatIds.map(processGroup));
            allMembersData = groupResults.flat();
    
            console.log(`生成CSV内容，总成员数: ${allMembersData.length}`);
            let csvContent = "\uFEFF群组名称,群组ID,成员类型,昵称,完整ID,状态,身份,离开时间,离开原因\n";
            allMembersData.forEach(row => {
                csvContent += `${this.escapeCSV(row.groupName)},${row.groupId},${row.memberType},${this.escapeCSV(row.name)},${row.id},${this.escapeCSV(row.status)},${row.role},${this.escapeCSV(row.leaveTime)},${this.escapeCSV(row.leaveReason)}\n`;
            });
    
            // 这里使用之前讨论的下载方法
            console.log('创建并下载CSV文件');
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const downloadWindow = window.open(url, '_blank');
            if (!downloadWindow) {
                WA_JS_Panel.showToast('CSV文件已准备好，但下载被浏览器阻止。请检查您的弹窗设置，或手动下载文件。');
                console.log('Download URL:', url);
            } else {
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }
    
            console.log('导出完成');
            WA_JS_Panel.showToast('选中群组成员数据已导出。如果没有自动下载，请检查浏览器设置。');
        } catch (error) {
            console.error('导出选中群组成员数据失败:', error);
            WA_JS_Panel.showToast('导出选中群组成员数据失败: ' + error.message);
        }
    },

    // 缺失号码检查：UI与逻辑
    lastMissingNumbersResults: [],

    showMissingNumbersWindow: function(groupIds) {
        try {
            const modalId = 'missingNumbersModal';
            let modal = document.getElementById(modalId);
            if (modal) modal.remove();
            // 样式：只注入一次
            if (!document.getElementById('missing-numbers-styles')) {
                const s = document.createElement('style');
                s.id = 'missing-numbers-styles';
                s.textContent = `
                    #missingNumbersModal .group-management-modal-content {
                        width: 90vw;
                        max-width: 90vw;
                        max-height: 90vh;
                        overflow: hidden;
                    }
                    #missingNumbersModal .group-management-modal-content.fullscreen {
                        width: 100vw;
                        height: 100vh;
                        max-width: 100vw;
                        max-height: 100vh;
                        border-radius: 0;
                    }
                    #missingNumbersModal .missing-toolbar {
                        position: sticky;
                        top: 0;
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 8px;
                        padding: 8px 0;
                        background: var(--wa-panel-modal-background, #fff);
                        border-bottom: 1px solid var(--wa-panel-border-color, #ddd);
                        z-index: 2;
                    }
                    #missingNumbersModal .missing-toolbar .left, 
                    #missingNumbersModal .missing-toolbar .right {
                        display: flex;
                        align-items: center;
                        gap: 8px;
                        flex-wrap: wrap;
                    }
                    #missingNumbersModal .missing-input {
                        margin: 8px 0;
                    }
                    #missingNumbersModal .missing-table-container {
                        overflow: auto;
                        max-height: calc(90vh - 220px);
                        border: 1px solid var(--wa-panel-border-color, #ddd);
                        border-radius: 6px;
                        background: var(--wa-panel-background, #fff);
                    }
                    #missingNumbersModal .group-management-modal-content.fullscreen .missing-table-container {
                        max-height: calc(100vh - 220px);
                    }
                    #missingNumbersModal table {
                        width: 100%;
                        border-collapse: collapse;
                        font-size: 13px;
                    }
                    #missingNumbersModal thead th {
                        position: sticky;
                        top: 0;
                        background: var(--wa-panel-background, #fff);
                        z-index: 1;
                    }
                    #missingNumbersModal th, #missingNumbersModal td {
                        border: 1px solid var(--wa-panel-table-border, #ccc);
                        padding: 6px;
                        vertical-align: top;
                    }
                    #missingNumbersModal td.missing-cell {
                        white-space: pre-wrap;
                        word-break: break-all;
                    }
                    #missingNumbersModal .back-to-top {
                        position: absolute;
                        right: 20px;
                        bottom: 16px;
                        z-index: 3;
                    }
                    body[data-panel-theme="dark"] #missingNumbersModal thead th {
                        background: var(--wa-panel-background, #202c33);
                    }
                `;
                document.head.appendChild(s);
            }
            modal = document.createElement('div');
            modal.id = modalId;
            modal.className = 'group-management-modal';
            modal.innerHTML = `
                <div class="group-management-modal-content">
                    <button class="close-button">&times;</button>
                    <h2>检查号码缺失 <span>(${groupIds.length} 个群组)</span></h2>
                    <div class="missing-toolbar">
                        <div class="left">
                            <input id="missingSearch" type="text" placeholder="搜索群名/ID">
                            <label><input type="checkbox" id="onlyShowMissing" checked> 仅显示有缺失</label>
                        </div>
                        <div class="right">
                            <button id="toggleFullscreen" class="secondary-button">全屏</button>
                            <button id="exportMissingResults" class="secondary-button" disabled>导出结果</button>
                            <button id="copyMissingResults" class="secondary-button" disabled>复制结果</button>
                        </div>
                    </div>
                    <div class="input-group missing-input">
                        <label for="missingNumbersInput">粘贴要检查的号码（每行一个或用逗号分隔）</label>
                        <textarea id="missingNumbersInput" rows="6" placeholder="例如:\n48667891332\n+49 176 14515678\n+44 7467 604382\n... "></textarea>
                        <div style="margin-top:6px;"><button id="startMissingCheck" class="primary-button">开始检查</button></div>
                    </div>
                    <div id="missingNumbersResults" style="margin-top: 12px;">
                        <div id="missingNumbersTableContainer" class="missing-table-container"></div>
                    </div>
                    <button id="scrollTopMissing" class="secondary-button back-to-top">回到顶部</button>
                </div>
            `;
            document.body.appendChild(modal);

            const closeButtons = modal.querySelectorAll('.close-button');
            closeButtons.forEach(b => b.addEventListener('click', () => modal.remove()));
            modal.addEventListener('click', (e) => { if (e.target === modal) modal.remove(); });

            modal.querySelector('#startMissingCheck').addEventListener('click', async () => {
                await this.runMissingNumbersCheck(groupIds);
            });
            modal.querySelector('#exportMissingResults').addEventListener('click', () => this.exportMissingNumbersResults());
            modal.querySelector('#copyMissingResults').addEventListener('click', () => this.copyMissingNumbersResults());
            modal.querySelector('#toggleFullscreen').addEventListener('click', () => this.toggleMissingFullscreen());
            modal.querySelector('#scrollTopMissing').addEventListener('click', () => this.scrollMissingToTop());
            modal.querySelector('#missingSearch').addEventListener('input', () => this.filterMissingResults());
            modal.querySelector('#onlyShowMissing').addEventListener('change', () => this.filterMissingResults());

            modal.style.display = 'flex';
        } catch (error) {
            console.error('显示缺失号码窗口失败:', error);
            alert('显示缺失号码窗口失败: ' + error.message);
        }
    },

    runMissingNumbersCheck: async function(groupIds) {
        try {
            const input = (document.getElementById('missingNumbersInput')?.value || '').trim();
            const numbers = this.parseNumbersInput(input);
            if (numbers.length === 0) {
                if (typeof WA_JS_Panel !== 'undefined' && typeof WA_JS_Panel.showToast === 'function') {
                    WA_JS_Panel.showToast('请输入要检查的号码');
                } else {
                    alert('请输入要检查的号码');
                }
                return;
            }

            const resultsContainer = document.getElementById('missingNumbersResults');
            resultsContainer.innerHTML = '<p>正在检查，请稍候...</p>';

            const digitsToCheck = numbers.map(this.cleanToComparableDigits);
            let lidDigitsMap = null; // 按需懒加载（wid -> lidDigits）

            const results = [];
            for (const groupId of groupIds) {
                try {
                    const { digitsSet: memberDigitsSet, usesLid } = await this.collectGroupMemberDigits(groupId);
                    const missing = [];
                    const compareStrict = !!usesLid;
                    const entries = numbers.map(n => ({ original: n, wid: this.formatToWid(n), digits: this.cleanToComparableDigits(n) }));
                    if (compareStrict && !lidDigitsMap) {
                        lidDigitsMap = await this.resolveNumbersToLidDigitsMap(numbers);
                    }
                    for (const entry of entries) {
                        const compareDigits = compareStrict ? (lidDigitsMap[entry.wid] || null) : entry.digits;
                        if (compareDigits && this.isDigitsInSet(compareDigits, memberDigitsSet, compareStrict)) continue;
                        // 输出统一为纯数字格式
                        const outDigits = entry.digits || this.cleanToComparableDigits(entry.original);
                        if (outDigits) missing.push(outDigits);
                    }
                    const groupName = await this.getGroupName(groupId) || `群组 ${groupId}`;
                    results.push({ groupId, groupName, missing });
                } catch (e) {
                    console.error('检查群组失败:', groupId, e);
                    const groupName = await this.getGroupName(groupId) || `群组 ${groupId}`;
                    results.push({ groupId, groupName, missing: [], error: e.message });
                }
            }

            this.lastMissingNumbersResults = results;
            this.renderMissingNumbersResults(results);

            const exportBtn = document.getElementById('exportMissingResults');
            const copyBtn = document.getElementById('copyMissingResults');
            if (exportBtn) exportBtn.disabled = false;
            if (copyBtn) copyBtn.disabled = false;

            if (typeof WA_JS_Panel !== 'undefined' && typeof WA_JS_Panel.showToast === 'function') {
                WA_JS_Panel.showToast('检查完成');
            }
        } catch (error) {
            console.error('执行缺失号码检查失败:', error);
            alert('执行缺失号码检查失败: ' + error.message);
        }
    },

    parseNumbersInput: function(input) {
        if (!input) return [];
        return input
            .split(/[\n,]+/)
            .map(s => s.trim())
            .filter(Boolean);
    },

    cleanToComparableDigits: function(value) {
        if (!value) return '';
        // 若传入完整JID，先截取 @ 前，再去掉设备后缀 :device
        let str = String(value);
        const atIdx = str.indexOf('@');
        if (atIdx >= 0) str = str.slice(0, atIdx);
        const colonIdx = str.indexOf(':');
        if (colonIdx >= 0) str = str.slice(0, colonIdx);
        return str.replace(/\D/g, '');
    },

    collectGroupMemberDigits: async function(groupId) {
        try {
            let participants = [];
            // 按你的要求：优先用群组API；失败时再尝试社区API
            try {
                participants = await WPP.group.getParticipants(groupId);
            } catch (e1) {
                try {
                    participants = await WPP.community.getParticipants(groupId);
                } catch (e2) {
                    participants = [];
                }
            }

            const digitsSet = new Set();
            let usesLid = false;
            const toDigits = (id) => {
                if (!id) return '';
                let s;
                if (typeof id === 'string') s = id; else s = (id._serialized || id.user || '');
                if (!s) return '';
                // 仅保留 @ 之前的 user 部分，并去除设备后缀 :device
                const atIdx = s.indexOf('@');
                if (atIdx >= 0) s = s.slice(0, atIdx);
                const colonIdx = s.indexOf(':');
                if (colonIdx >= 0) s = s.slice(0, colonIdx);
                return s.replace(/\D/g, '');
            };
            participants.forEach(p => {
                const pid = (p && (p.id !== undefined ? p.id : p)) || '';
                if (typeof pid === 'string' ? pid.includes('@lid') : (pid?._serialized || '').includes('@lid')) {
                    usesLid = true;
                }
                const numeric = toDigits(pid);
                if (numeric) digitsSet.add(numeric);
            });
            return { digitsSet, usesLid };
        } catch (error) {
            console.error('收集群成员号码失败:', error);
            return { digitsSet: new Set(), usesLid: false };
        }
    },

    isDigitsInSet: function(targetDigits, memberDigitsSet, strict) {
        if (strict) {
            return memberDigitsSet.has(targetDigits);
        }
        if (memberDigitsSet.has(targetDigits)) return true;
        for (const member of memberDigitsSet) {
            if (member.endsWith(targetDigits) || targetDigits.endsWith(member)) return true;
        }
        return false;
    },

    lidDigitsCache: {},

    resolveNumbersToLidDigitsMap: async function(numbers) {
        try {
            const tasks = numbers.map(async (n) => {
                const formatted = this.formatToWid(n);
                if (this.lidDigitsCache[formatted]) return { wid: formatted, digits: this.lidDigitsCache[formatted] };
                try {
                    const res = await WPP.contact.queryExists(formatted);
                    const lid = res && res.lid;
                    if (lid) {
                        const digits = this.cleanToComparableDigits(lid);
                        this.lidDigitsCache[formatted] = digits;
                        return { wid: formatted, digits };
                    }
                    return { wid: formatted, digits: null };
                } catch (e) {
                    return { wid: formatted, digits: null };
                }
            });
            const arr = await Promise.all(tasks);
            const map = {};
            arr.forEach(item => { if (item && item.wid) map[item.wid] = item.digits; });
            return map;
        } catch (error) {
            console.error('解析号码为LID失败:', error);
            return {};
        }
    },

    renderMissingNumbersResults: function(results) {
        const container = document.getElementById('missingNumbersResults');
        if (!container) return;
        if (!Array.isArray(results) || results.length === 0) {
            container.innerHTML = '<p>没有结果。</p>';
            return;
        }

        const tableHeader = `
            <div class="missing-table-container">
            <table id="missingNumbersTable" style="width:100%; border-collapse: collapse;">
                <thead>
                    <tr>
                        <th style="border:1px solid var(--wa-panel-table-border); padding:6px;">群组名称</th>
                        <th style="border:1px solid var(--wa-panel-table-border); padding:6px;">群组ID</th>
                        <th style="border:1px solid var(--wa-panel-table-border); padding:6px;">缺失数量</th>
                        <th style="border:1px solid var(--wa-panel-table-border); padding:6px;">缺失号码</th>
                    </tr>
                </thead>
                <tbody>
        `;

        const rows = results.map(r => {
            const missingText = r.missing && r.missing.length ? r.missing.join(', ') : '—';
            return `
                <tr>
                    <td style="border:1px solid var(--wa-panel-table-border); padding:6px;">${this.escapeCSV(r.groupName)}</td>
                    <td style="border:1px solid var(--wa-panel-table-border); padding:6px;">${r.groupId}</td>
                    <td style="border:1px solid var(--wa-panel-table-border); padding:6px;">${r.missing?.length || 0}</td>
                    <td class="missing-cell" style="border:1px solid var(--wa-panel-table-border); padding:6px;">${missingText}</td>
                </tr>
            `;
        }).join('');

        const tableFooter = `</tbody></table></div>`;
        container.innerHTML = tableHeader + rows + tableFooter;
    },

    filterMissingResults: function() {
        const table = document.getElementById('missingNumbersTable');
        if (!table) return;
        const keyword = (document.getElementById('missingSearch')?.value || '').toLowerCase().trim();
        const onlyMissing = document.getElementById('onlyShowMissing')?.checked;
        const rows = table.querySelectorAll('tbody tr');
        rows.forEach(row => {
            const groupName = (row.children[0]?.textContent || '').toLowerCase();
            const groupId = (row.children[1]?.textContent || '').toLowerCase();
            const countText = row.children[2]?.textContent || '0';
            const count = parseInt(countText) || 0;
            const keywordOk = !keyword || groupName.includes(keyword) || groupId.includes(keyword);
            const missingOk = !onlyMissing || count > 0;
            row.style.display = (keywordOk && missingOk) ? '' : 'none';
        });
    },

    toggleMissingFullscreen: function() {
        const content = document.querySelector('#missingNumbersModal .group-management-modal-content');
        if (!content) return;
        content.classList.toggle('fullscreen');
    },

    scrollMissingToTop: function() {
        const container = document.querySelector('#missingNumbersModal .missing-table-container');
        if (container) container.scrollTo({ top: 0, behavior: 'smooth' });
    },

    exportMissingNumbersResults: function() {
        try {
            const data = this.lastMissingNumbersResults || [];
            if (!data.length) {
                if (typeof WA_JS_Panel !== 'undefined' && typeof WA_JS_Panel.showToast === 'function') {
                    WA_JS_Panel.showToast('没有可导出的结果');
                } else {
                    alert('没有可导出的结果');
                }
                return;
            }
            let csv = '\uFEFF群组名称,群组ID,缺失号码\n';
            data.forEach(r => {
                if (r.missing && r.missing.length) {
                    r.missing.forEach(num => {
                        csv += `${this.escapeCSV(r.groupName)},${r.groupId},${num}\n`;
                    });
                } else {
                    csv += `${this.escapeCSV(r.groupName)},${r.groupId},\n`;
                }
            });
            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = '群组缺失号码结果.csv';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (error) {
            console.error('导出缺失号码结果失败:', error);
            alert('导出缺失号码结果失败: ' + error.message);
        }
    },

    copyMissingNumbersResults: async function() {
        const data = this.lastMissingNumbersResults || [];
        if (!data.length) {
            if (typeof WA_JS_Panel !== 'undefined' && typeof WA_JS_Panel.showToast === 'function') {
                WA_JS_Panel.showToast('没有可复制的结果');
            } else {
                alert('没有可复制的结果');
            }
            return;
        }
        const text = data.map(r => {
            const list = (r.missing && r.missing.length) ? r.missing.join(', ') : '无';
            return `${r.groupName} (${r.groupId}) 缺失: ${list}`;
        }).join('\n');
        try {
            await navigator.clipboard.writeText(text);
            if (typeof WA_JS_Panel !== 'undefined' && typeof WA_JS_Panel.showToast === 'function') {
                WA_JS_Panel.showToast('结果已复制到剪贴板');
            } else {
                alert('结果已复制到剪贴板');
            }
        } catch (e) {
            console.error('复制失败:', e);
            alert('复制失败: ' + e.message);
        }
    },
    
    getMemberInfoWithRetry: async function(participant, retries = 3) {
        for (let i = 0; i < retries; i++) {
            try {
                return await this.getMemberInfo(participant);
            } catch (error) {
                if (i === retries - 1) throw error;
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }
    },
    
    getMemberInfo: async function(participant) {
        const participantId = participant.id?._serialized || participant.id;
        if (!participantId) {
            console.error('无效的参与者ID:', participant);
            return {
                name: '未知',
                id: '未知',
                status: '无法获取状态',
                role: '未知'
            };
        }
        const [contact, status] = await Promise.all([
            WPP.contact.get(participantId),
            WPP.contact.getStatus(participantId).catch(() => '无状态')
        ]);
        return {
            name: contact?.pushname || '未知',
            id: participantId,
            status: status || '无状态',
            role: participant.isAdmin ? '管理员' : '成员'
        };
    },

    // ===== WID -> LID 工具与执行封装 =====
    resolveIdsToLids: async function(ids) {
        try {
            const tasks = ids.map(async (id) => {
                try {
                    if (typeof id !== 'string') return id;
                    if (id.endsWith('@lid')) return id;
                    const res = await WPP.contact.queryExists(id);
                    if (res && res.lid) {
                        return res.lid; // 例如 218631132721288@lid
                    }
                    return id;
                } catch (e) {
                    return id;
                }
            });
            const mapped = await Promise.all(tasks);
            return mapped;
        } catch (e) {
            return ids;
        }
    },

    // 先添加到通讯录工具：生成随机名称并保存（仅对 @c.us 可保存）
    ensureContactsSaved: async function(ids) {
        const genName = (i) => `test${Math.floor(Math.random() * 9000 + 1000)}_${i}`;
        const toWid = (id) => {
            if (typeof id !== 'string') return null;
            if (id.endsWith('@c.us')) return id;
            if (id.endsWith('@lid')) return null; // lid 无法直接保存为通讯录
            const digits = this.cleanToComparableDigits(id);
            return digits ? `${digits}@c.us` : null;
        };
        const unique = Array.from(new Set(ids.map(toWid).filter(Boolean)));
        let idx = 1;
        for (const wid of unique) {
            try {
                const name = genName(idx++);
                await WPP.contact.save(wid, name, { syncAdressBook: true });
                await this.delay(300);
            } catch (e) {
                console.warn('保存到通讯录失败:', wid, e);
            }
        }
    },
    
    leaveSelectedGroups: async function(groupIds) {
        console.log('开始退出选中群组操作', groupIds);
    
        if (!Array.isArray(groupIds) || groupIds.length === 0) {
            console.error('无效的群组ID列表');
            WA_JS_Panel.showToast('无效的群组ID列表');
            return;
        }
    
        if (!confirm(`确定要退出这 ${groupIds.length} 个群组吗？`)) {
            console.log('用户取消了退出群组操作');
            return;
        }
    
        const delay = 1000; // 使用固定延迟，避免读取可能不存在的元素
        const results = [];
    
        for (const groupId of groupIds) {
            console.log(`正在处理群组: ${groupId}`);
            try {
                await WPP.group.leave(groupId);
                results.push(`成功退出群组 ${groupId}`);
                console.log(`成功退出群组 ${groupId}`);
                await new Promise(resolve => setTimeout(resolve, delay));
            } catch (error) {
                console.error(`退出群组 ${groupId} 失败:`, error);
                results.push(`退出群组 ${groupId} 失败: ${error.message}`);
            }
        }
    
        console.log('退出群组操作完成，结果:', results);
        WA_JS_Panel.showToast(results.join('\n'));
    
        // 可能需要在这里更新UI，比如刷新群组列表
        this.refreshGroupList(); // 假设你有这样一个方法来刷新群组列表
    },
    
    refreshGroupList: function() {
        // 实现刷新群组列表的逻辑
        console.log('刷新群组列表');
        // 例如：this.loadChats('groups');
    },
    
    escapeCSV: function(field) {
        if (field === null || field === undefined) {
            return '';
        }
        field = field.toString();
        if (field.includes('"') || field.includes(',') || field.includes('\n')) {
            return `"${field.replace(/"/g, '""')}"`;
        }
        return field;
    },    

    initContactLookup: function() {
        this.createContactLookupUI();
        this.bindContactLookupEvents();
    },

    createContactLookupUI: function() {
        const lookupButton = document.createElement('button');
        lookupButton.id = 'showContactLookup';
        lookupButton.textContent = '联系人检索';
        lookupButton.className = 'modern-button';
    
        const modal = document.createElement('div');
        modal.id = 'contactLookupModal';
        modal.className = 'modern-modal';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="lookup-toolbar">
                    <h3 style="margin:0;">联系人检索</h3>
                </div>
                <div class="input-group">
                    <textarea id="phoneNumbers" rows="5" placeholder="输入手机号码，每行一个或用逗号分隔"></textarea>
                </div>
                <div class="input-group">
                    <label for="csvFileInput" class="file-input-label">
                        选择CSV文件
                        <input type="file" id="csvFileInput" accept=".csv">
                    </label>
                </div>
                <div class="input-group" style="display:flex; gap:10px; align-items:center; flex-wrap:wrap;">
                    <label style="display:flex; align-items:center; gap:6px;"><input type="checkbox" id="lookupIncludeAvatar" checked> 获取头像链接</label>
                    <label style="display:flex; align-items:center; gap:6px;"><input type="checkbox" id="lookupIncludeLid" checked> 获取LID</label>
                    <label style="display:flex; align-items:center; gap:6px;"><input type="checkbox" id="lookupIncludeWid"> 显示WID列</label>
                    <label style="display:flex; align-items:center; gap:6px;"><input type="checkbox" id="lookupIncludeAvatarPreview" checked> 显示头像预览</label>
                    <label style="display:flex; align-items:center; gap:6px;">
                        并发数
                        <input type="number" id="lookupConcurrency" min="1" max="32" value="12" style="width:64px;">
                    </label>
                </div>
                <div id="lookupProgress" style="display:none; margin:8px 0;">
                    <div style="position:relative; background: var(--wa-panel-background-deep,#f5f5f5); border:1px solid var(--wa-panel-border-color,#ddd); height:10px; border-radius:6px; overflow:hidden;">
                        <div id="lookupProgressBar" style="position:absolute; left:0; top:0; height:100%; width:0%; background: var(--wa-panel-accent-color,#25D366);"></div>
                    </div>
                    <div id="lookupProgressText" style="margin-top:6px; font-size:12px; color: var(--wa-panel-text-secondary,#666);">准备中...</div>
                </div>
                <div class="button-group lookup-actions">
                    <button id="startLookup" class="primary-button">开始检索</button>
                    <button id="cancelLookup" class="secondary-button" style="display:none;">取消</button>
                    <button id="exportResults" class="secondary-button">导出结果</button>
                </div>
                <div id="lookupResults"></div>
            </div>
        `;
    
        const contactFunctionsDiv = document.getElementById('contactFunctions');
        contactFunctionsDiv.style.position = 'relative';
        contactFunctionsDiv.appendChild(lookupButton);
        document.body.appendChild(modal);
    },

    bindContactLookupEvents: function() {
        document.getElementById('showContactLookup').addEventListener('click', () => {
            document.getElementById('contactLookupModal').style.display = 'flex';
        });
    
        document.getElementById('contactLookupModal').addEventListener('click', (e) => {
            if (e.target.id === 'contactLookupModal') {
                e.target.style.display = 'none';
            }
        });

        document.getElementById('startLookup').addEventListener('click', this.performContactLookup.bind(this));
        document.getElementById('exportResults').addEventListener('click', this.exportLookupResults.bind(this));
        document.getElementById('cancelLookup').addEventListener('click', () => { this._lookupCancelled = true; });
        document.getElementById('csvFileInput').addEventListener('change', this.handleFileUpload.bind(this));
    },

    handleFileUpload: function(event) {
        const file = event.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                const content = e.target.result;
                document.getElementById('phoneNumbers').value = content;
            };
            reader.readAsText(file);
        }
    },

    performContactLookup: async function() {
        const phoneNumbers = this.parsePhoneNumbers(document.getElementById('phoneNumbers').value);
        const includeAvatar = document.getElementById('lookupIncludeAvatar')?.checked;
        const includeLid = document.getElementById('lookupIncludeLid')?.checked;
        const includeWid = document.getElementById('lookupIncludeWid')?.checked;
        const includeAvatarPreview = document.getElementById('lookupIncludeAvatarPreview')?.checked;
        const concurrency = Math.max(1, Math.min(32, parseInt(document.getElementById('lookupConcurrency')?.value) || 12));

        const startBtn = document.getElementById('startLookup');
        const cancelBtn = document.getElementById('cancelLookup');
        const progressWrap = document.getElementById('lookupProgress');
        const progressBar = document.getElementById('lookupProgressBar');
        const progressText = document.getElementById('lookupProgressText');
        const resultsContainer = document.getElementById('lookupResults');

        if (!phoneNumbers.length) {
            WA_JS_Panel.showToast('请输入要检索的号码');
            return;
        }

        // 初始化 UI
        resultsContainer.innerHTML = '';
        this._lookupIncludeWid = !!includeWid;
        this._lookupIncludeLid = !!includeLid;
        this._lookupIncludeAvatarPreview = !!includeAvatarPreview;
        this._lookupIncludeAvatarLink = !!includeAvatar;
        this.renderLookupTableHeader({ includeWid: this._lookupIncludeWid, includeLid: this._lookupIncludeLid, includeAvatarPreview: this._lookupIncludeAvatarPreview, includeAvatarLink: this._lookupIncludeAvatarLink });
        this.lookupResultsData = [];
        this._lookupCancelled = false;
        if (startBtn) { startBtn.disabled = true; }
        if (cancelBtn) { cancelBtn.style.display = ''; cancelBtn.disabled = false; }
        if (progressWrap) { progressWrap.style.display = 'block'; }
        if (progressBar) { progressBar.style.width = '0%'; }
        if (progressText) { progressText.textContent = `0/${phoneNumbers.length} 开始...`; }

        // 并发队列
        let index = 0;
        let completed = 0;
        let registeredCount = 0;
        let unregisteredCount = 0;
        const tbody = document.getElementById('lookupResultsBody');
        let batchBuffer = [];
        const flushBatch = () => {
            if (!tbody || batchBuffer.length === 0) return;
            const frag = document.createDocumentFragment();
            for (const row of batchBuffer) frag.appendChild(row);
            tbody.appendChild(frag);
            batchBuffer = [];
        };

        const next = async () => {
            if (this._lookupCancelled) return;
            const i = index++;
            if (i >= phoneNumbers.length) return;
            const number = phoneNumbers[i];
            const wid = this.formatToWid(number);
            const widDigits = this.cleanToComparableDigits(wid);
            let rowData = { input: number, wid, widDigits, biz: null, status: '', lid: '', lidDigits: '', avatarUrl: '', pushname: '' };
            try {
                const exists = await WPP.contact.queryExists(wid);
                if (exists) {
                    rowData.wid = exists.wid || wid;
                    rowData.biz = !!exists.biz;
                    rowData.status = exists.status || '';
                    if (includeLid && exists.lid) {
                        rowData.lid = exists.lid;
                        rowData.lidDigits = this.cleanToComparableDigits(exists.lid);
                    }
                    registeredCount++;
                } else {
                    // 未注册：计数并跳过渲染
                    unregisteredCount++;
                    completed++;
                    if (progressBar) {
                        const pct = Math.round((completed / phoneNumbers.length) * 100);
                        progressBar.style.width = pct + '%';
                    }
                    if (progressText) {
                        progressText.textContent = `${completed}/${phoneNumbers.length} 已完成 · 有账户 ${registeredCount} · 未注册 ${unregisteredCount}`;
                    }
                    if (!this._lookupCancelled) await next();
                    return;
                }
                try {
                    const contact = await WPP.contact.get(wid);
                    rowData.pushname = contact?.pushname || '';
                } catch (e1) {}
                if (includeAvatar || includeAvatarPreview) {
                    try {
                        rowData.avatarUrl = await WPP.contact.getProfilePictureUrl(wid);
                    } catch (e2) {}
                }
            } catch (err) {
                console.error(`检索 ${wid} 失败:`, err);
            }

            this.lookupResultsData.push(rowData);
            const rowEl = this.renderLookupRow(rowData);
            batchBuffer.push(rowEl);
            if (batchBuffer.length >= 50) flushBatch();

            completed++;
            if (progressBar) {
                const pct = Math.round((completed / phoneNumbers.length) * 100);
                progressBar.style.width = pct + '%';
            }
            if (progressText) {
                progressText.textContent = `${completed}/${phoneNumbers.length} 已完成 · 有账户 ${registeredCount} · 未注册 ${unregisteredCount}`;
            }

            if (!this._lookupCancelled) await next();
        };

        // 启动并发 worker
        const workers = Array.from({ length: Math.min(concurrency, phoneNumbers.length) }, () => next());
        await Promise.all(workers);
        flushBatch();

        if (cancelBtn) cancelBtn.style.display = 'none';
        if (startBtn) startBtn.disabled = false;
        if (progressText) progressText.textContent += this._lookupCancelled ? '（已取消）' : '（完成）';
    },

    renderLookupTableHeader: function(opts) {
        const container = document.getElementById('lookupResults');
        const table = document.createElement('table');
        table.style.width = '100%';
        table.style.borderCollapse = 'collapse';
        const parts = [];
        parts.push('<th>原始输入</th>');
        parts.push('<th>名称</th>');
        parts.push('<th>映射手机号</th>');
        if (opts.includeWid) parts.push('<th>WID</th>');
        if (opts.includeLid) parts.push('<th>LID</th>');
        parts.push('<th>签名</th>');
        if (opts.includeAvatarPreview) parts.push('<th>头像预览</th>');
        if (opts.includeAvatarLink) parts.push('<th>头像链接</th>');
        table.innerHTML = `
            <thead>
                <tr>${parts.join('')}</tr>
            </thead>
            <tbody id="lookupResultsBody"></tbody>
        `;
        container.appendChild(table);
    },

    renderLookupRow: function(d) {
        const tr = document.createElement('tr');
        const td = (text) => { const el = document.createElement('td'); el.textContent = text ?? ''; el.style.border = '1px solid var(--wa-panel-table-border,#ccc)'; el.style.padding = '4px'; return el; };
        tr.appendChild(td(d.input));
        {
            const nameWithBiz = d.pushname ? (d.biz ? `${d.pushname}（商业号）` : d.pushname) : (d.biz ? '（商业号）' : '');
            tr.appendChild(td(nameWithBiz));
        }
        tr.appendChild(td(d.widDigits || ''));
        if (this._lookupIncludeWid) {
            tr.appendChild(td(d.wid));
        }
        if (this._lookupIncludeLid) {
            tr.appendChild(td(d.lid || ''));
        }
        tr.appendChild(td(d.status || ''));
        if (this._lookupIncludeAvatarPreview) {
            const avatarCell = document.createElement('td');
            avatarCell.style.border = '1px solid var(--wa-panel-table-border,#ccc)';
            avatarCell.style.padding = '4px';
            if (d.avatarUrl) {
                const img = document.createElement('img');
                img.src = d.avatarUrl;
                img.alt = 'avatar';
                img.style.width = '40px';
                img.style.height = '40px';
                img.style.objectFit = 'cover';
                img.onerror = () => { img.style.display = 'none'; };
                avatarCell.appendChild(img);
            }
            tr.appendChild(avatarCell);
        }
        if (this._lookupIncludeAvatarLink) {
            const linkCell = document.createElement('td');
            linkCell.style.border = '1px solid var(--wa-panel-table-border,#ccc)';
            linkCell.style.padding = '4px';
            if (d.avatarUrl) {
                const a = document.createElement('a');
                a.href = d.avatarUrl;
                a.target = '_blank';
                a.textContent = '打开';
                linkCell.appendChild(a);
            }
            tr.appendChild(linkCell);
        }
        return tr;
    },

    parsePhoneNumbers: function(input) {
        return input.split(/[\n,]+/).map(num => num.trim()).filter(Boolean);
    },

    formatToWid: function(phoneNumber) {
        const cleanNumber = phoneNumber.replace(/\D/g, '');
        return `${cleanNumber}@c.us`;
    },

    displayLookupResults: function(results, nullCount) {
        const resultsContainer = document.getElementById('lookupResults');
        resultsContainer.innerHTML = `
            <h4>检索结果</h4>
            <p>无效号码数量: ${nullCount}</p>
            <table>
                <tr><th>WID</th><th>状态</th><th>是否商业账户</th><th>商业账户名称</th></tr>
                ${results.map(r => `
                    <tr>
                        <td>${r.wid}</td>
                        <td>${r.status}</td>
                        <td>${r.isBusiness ? '是' : '否'}</td>
                        <td>${r.businessName}</td>
                    </tr>
                `).join('')}
            </table>
        `;
    },

    exportLookupResults: function() {
        const data = this.lookupResultsData || [];
        if (!data.length) {
            WA_JS_Panel.showToast('没有可导出的结果');
            return;
        }
        const header = (() => {
            const h = ['原始输入','名称','映射手机号'];
            if (this._lookupIncludeWid) h.push('WID');
            if (this._lookupIncludeLid) h.push('LID');
            h.push('签名');
            if (this._lookupIncludeAvatarPreview) h.push('头像预览');
            if (this._lookupIncludeAvatarLink) h.push('头像链接');
            return h;
        })();
        let csv = '\uFEFF' + header.join(',') + '\n';
        const esc = (v) => {
            const s = (v === undefined || v === null) ? '' : String(v);
            return '"' + s.replace(/"/g, '""') + '"';
        };
        data.forEach(d => {
            const nameWithBiz = d.pushname ? (d.biz ? `${d.pushname}（商业号）` : d.pushname) : (d.biz ? '（商业号）' : '');
            const row = [d.input, nameWithBiz, d.widDigits || ''];
            if (this._lookupIncludeWid) row.push(d.wid || '');
            if (this._lookupIncludeLid) row.push(d.lid || '');
            row.push(d.status || '');
            if (this._lookupIncludeAvatarPreview) row.push(d.avatarUrl ? '[preview]' : '');
            if (this._lookupIncludeAvatarLink) row.push(d.avatarUrl || '');
            csv += row.map(esc).join(',') + '\n';
        });
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = '联系人检索结果.csv';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 500);
    },

    // 新增：idTagsList管理相关方法
    initIdTagsListManager: function() {
        // 在联系人功能区添加idTagsList管理区域
        let container = document.getElementById('contactFunctions');
        if (!container) return;
        let idTagsSection = document.createElement('div');
        idTagsSection.id = 'contact-id-tags-section';
        idTagsSection.innerHTML = `
            <div id="contactIdTagsList" class="id-tags-list" style="display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; align-items: center;"></div>
        `;
        // 聊天列表功能标题和标签区同一行flex布局
        let h4 = container.querySelector('h4');
        if (h4) {
            // 创建flex容器
            let flexRow = document.createElement('div');
            flexRow.style.display = 'flex';
            flexRow.style.justifyContent = 'space-between';
            flexRow.style.alignItems = 'center';
            flexRow.style.marginBottom = '8px';
            // 移动h4和标签区到flex容器
            h4.parentNode.insertBefore(flexRow, h4);
            flexRow.appendChild(h4);
            flexRow.appendChild(idTagsSection);
        } else {
            container.appendChild(idTagsSection);
        }
        this.renderIdTagsList();
        // “添加选中到标签”按钮逻辑不变
        const btnBar = document.querySelector('#copySelectedChats')?.parentElement;
        if (btnBar && !document.getElementById('addSelectedToIdTagBtn')) {
            const addBtn = document.createElement('button');
            addBtn.id = 'addSelectedToIdTagBtn';
            addBtn.textContent = '添加选中到标签';
            addBtn.style.marginLeft = '8px';
            addBtn.onclick = async () => {
                // 获取选中ID
                const selected = Array.from(document.querySelectorAll('#chatList tbody input[type="checkbox"]:checked')).map(cb => cb.value);
                if (selected.length === 0) {
                    WA_JS_Panel.showToast('请先勾选要添加的联系人或群组');
                    return;
                }
                // 选择标签名
                let tags = {};
                if (window.ChatFunctions && typeof window.ChatFunctions.loadIdTags === 'function') {
                    tags = window.ChatFunctions.loadIdTags();
                }
                let tagName = prompt('请输入标签名（可新建或选择已有标签）：\n' + Object.keys(tags).join(', '));
                if (!tagName) return;
                tagName = tagName.trim();
                // 合并ID
                let oldIds = tags[tagName] ? tags[tagName].split(/[\n,]+/).map(i=>i.trim()).filter(Boolean) : [];
                let newIds = Array.from(new Set([...oldIds, ...selected]));
                await window.ChatFunctions.saveIdTag(tagName, newIds.join('\n'));
                this.renderIdTagsList();
                try { window.dispatchEvent(new CustomEvent('wa:idTags-updated', { detail: { source: 'contact' } })); } catch (e) {}
                WA_JS_Panel.showToast('已批量添加到标签');
            };
            btnBar.appendChild(addBtn);
        }
    },
    renderIdTagsList: function() {
        const listDiv = document.getElementById('contactIdTagsList');
        if (!listDiv) return;
        listDiv.innerHTML = '';
        let tags = {};
        if (window.ChatFunctions && typeof window.ChatFunctions.loadIdTags === 'function') {
            tags = window.ChatFunctions.loadIdTags();
        }
        Object.keys(tags).forEach(tag => {
            const tagElement = document.createElement('span');
            tagElement.className = 'id-tag';
            tagElement.textContent = tag;
            tagElement.title = '点击填充ID，右键删除，双击选中表格';
            // 美化标签样式
            tagElement.style.display = 'inline-block';
            tagElement.style.background = 'var(--wa-panel-accent-color, #25D366)';
            tagElement.style.color = 'white';
            tagElement.style.borderRadius = '16px';
            tagElement.style.padding = '4px 14px';
            tagElement.style.fontSize = '13px';
            tagElement.style.cursor = 'pointer';
            tagElement.style.transition = 'background 0.2s, box-shadow 0.2s';
            tagElement.style.boxShadow = '0 1px 4px rgba(0,0,0,0.04)';
            tagElement.style.userSelect = 'none';
            tagElement.style.marginBottom = '4px';
            tagElement.onmouseenter = () => { tagElement.style.background = 'var(--wa-panel-button-hover, #128C7E)'; };
            tagElement.onmouseleave = () => { tagElement.style.background = 'var(--wa-panel-accent-color, #25D366)'; };
            tagElement.onclick = () => {
                // 单击填充到输入框（如有）
                if (document.getElementById('newIdTagName')) document.getElementById('newIdTagName').value = tag;
                if (document.getElementById('newIdTagIds')) document.getElementById('newIdTagIds').value = tags[tag];
            };
            tagElement.oncontextmenu = async (e) => {
                e.preventDefault();
                if (confirm(`是否删除标签 "${tag}"?`)) {
                    if (window.ChatFunctions && typeof window.ChatFunctions.deleteIdTag === 'function') {
                        await window.ChatFunctions.deleteIdTag(tag);
                        this.renderIdTagsList();
                        try { window.dispatchEvent(new CustomEvent('wa:idTags-updated', { detail: { source: 'contact' } })); } catch (e) {}
                        WA_JS_Panel.showToast('标签已删除');
                    }
                }
            };
            tagElement.ondblclick = () => {
                document.querySelectorAll('#chatList tbody input[type="checkbox"]').forEach(cb => cb.checked = false);
                const idArr = tags[tag].split(/[\n,]+/).map(i=>i.trim()).filter(Boolean);
                const headers = Array.from(document.querySelectorAll('#chatList thead th'));
                // 优先寻找精确的 WID/完整ID 列
                let idColIndex = headers.findIndex(h => /^(WID|完整ID)$/i.test(h.textContent.trim()));
                if (idColIndex < 0) {
                    // 退化到包含 ID 的列
                    idColIndex = headers.findIndex(h => /ID/.test(h.textContent));
                }
                document.querySelectorAll('#chatList tbody tr').forEach(row => {
                    const cell = idColIndex >= 0 ? row.children[idColIndex] : null;
                    const text = cell ? cell.textContent.trim() : '';
                    if (text && idArr.includes(text)) {
                        const cb = row.querySelector('input[type="checkbox"]');
                        if (cb) cb.checked = true;
                    }
                });
                WA_JS_Panel.showToast('已根据标签自动选中联系人/群组');
            };
            listDiv.appendChild(tagElement);
        });
    },

};

async function copyToClipboard(text) {
    try {
        await navigator.clipboard.writeText(text);
        console.log('Copied to clipboard');
        alert('已复制到剪贴板');
    } catch (err) {
        console.error('Failed to copy: ', err);
        alert('复制到剪贴板失败，请手动复制');
    }
}

// 暴露全局函数以供HTML中的onclick调用
window.ContactFunctions = ContactFunctions;
