const mongoose = require('mongoose');

// 后台搜索任务结果模型 - 搜索结果的路径按数据列表方式保存到数据库
const searchResultSchema = new mongoose.Schema({
    taskId: {
        type: Number,
        required: true,
        unique: true,
        index: true
    },
    username: {
        type: String,
        required: true,
        index: true
    },
    keyword: {
        type: String,
        default: ''
    },
    searchPath: {
        type: String,
        default: ''
    },
    searchType: {
        type: String,
        default: 'all'
    },
    items: [{
        name: String,
        path: String,
        parentPath: String,
        serverPath: String,
        type: { type: String, enum: ['file', 'directory'] },
        size: { type: Number, default: 0 },
        mtime: Date
    }],
    totalCount: {
        type: Number,
        default: 0
    },
    truncated: {
        type: Boolean,
        default: false
    },
    duration: {
        type: Number // 毫秒
    },
    completedAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

// 创建索引
searchResultSchema.index({ username: 1, completedAt: -1 });

module.exports = mongoose.model('SearchResult', searchResultSchema);
