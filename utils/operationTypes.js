/**
 * 操作类型统一配置
 * 
 * 所有页面和服务都应使用此配置，确保操作类型的一致性
 */

const OPERATION_TYPES = {
    // 文件操作
    upload: {
        label: '上传',
        icon: 'bi-upload',
        color: '#4CAF50',
        category: 'file'
    },
    download: {
        label: '下载',
        icon: 'bi-download',
        color: '#2196F3',
        category: 'file'
    },
    copy: {
        label: '复制',
        icon: 'bi-files',
        color: '#009688',
        category: 'file'
    },
    move: {
        label: '移动',
        icon: 'bi-arrow-right',
        color: '#FF9800',
        category: 'file'
    },
    delete: {
        label: '删除',
        icon: 'bi-trash',
        color: '#f44336',
        category: 'file'
    },
    rename: {
        label: '重命名',
        icon: 'bi-pencil',
        color: '#9C27B0',
        category: 'file'
    },

    // 目录操作
    create_directory: {
        label: '创建文件夹',
        icon: 'bi-folder-plus',
        color: '#00BCD4',
        category: 'directory'
    },

    // 压缩/解压操作
    archive: {
        label: '归档',
        icon: 'bi-archive',
        color: '#795548',
        category: 'archive'
    },
    extract: {
        label: '解压',
        icon: 'bi-archive-fill',
        color: '#607D8B',
        category: 'archive'
    }
};

/**
 * 获取所有操作类型
 */
function getAllOperationTypes() {
    return Object.keys(OPERATION_TYPES);
}

/**
 * 获取操作类型配置
 */
function getOperationTypeConfig(type) {
    return OPERATION_TYPES[type] || {
        label: type,
        icon: 'bi-activity',
        color: '#666',
        category: 'unknown'
    };
}

/**
 * 获取操作类型标签
 */
function getOperationTypeLabel(type) {
    return getOperationTypeConfig(type).label;
}

/**
 * 获取操作类型图标
 */
function getOperationTypeIcon(type) {
    return getOperationTypeConfig(type).icon;
}

/**
 * 获取操作类型颜色
 */
function getOperationTypeColor(type) {
    return getOperationTypeConfig(type).color;
}

/**
 * 获取操作类型分类
 */
function getOperationTypeCategory(type) {
    return getOperationTypeConfig(type).category;
}

/**
 * 按分类获取操作类型
 */
function getOperationsByCategory(category) {
    return Object.entries(OPERATION_TYPES)
        .filter(([_, config]) => config.category === category)
        .map(([type, _]) => type);
}

/**
 * 获取分类列表
 */
function getCategories() {
    const categories = new Set();
    Object.values(OPERATION_TYPES).forEach(config => {
        categories.add(config.category);
    });
    return Array.from(categories);
}

/**
 * 验证操作类型是否有效
 */
function isValidOperationType(type) {
    return type in OPERATION_TYPES;
}

/**
 * 导出配置（用于前端）
 */
function exportConfig() {
    return {
        types: OPERATION_TYPES,
        allTypes: getAllOperationTypes(),
        categories: getCategories()
    };
}

// 导出
module.exports = {
    OPERATION_TYPES,
    getAllOperationTypes,
    getOperationTypeConfig,
    getOperationTypeLabel,
    getOperationTypeIcon,
    getOperationTypeColor,
    getOperationTypeCategory,
    getOperationsByCategory,
    getCategories,
    isValidOperationType,
    exportConfig
};
