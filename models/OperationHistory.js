const mongoose = require('mongoose');
const { getAllOperationTypes } = require('../utils/operationTypes');

// 操作历史记录模型
const operationHistorySchema = new mongoose.Schema({
    username: {
        type: String,
        required: true,
        index: true
    },
    operationType: {
        type: String,
        required: true,
        enum: getAllOperationTypes()
    },
    operationDescription: {
        type: String,
        required: true
    },
    items: [{
        name: String,
        type: { type: String, enum: ['file', 'directory'] },
        path: String,
        size: Number,
        status: { type: String, enum: ['pending', 'success', 'failed', 'skipped'] },
        error: String
    }],
    sourcePath: String,
    targetPath: String,
    itemCount: {
        type: Number,
        default: 0
    },
    successCount: {
        type: Number,
        default: 0
    },
    failedCount: {
        type: Number,
        default: 0
    },
    startTime: {
        type: Date,
        default: Date.now,
        required: true
    },
    endTime: {
        type: Date
    },
    duration: {
        type: Number  // 毫秒
    },
    ipAddress: String,
    userAgent: String,
    sessionId: String,
    metadata: mongoose.Schema.Types.Mixed // 额外的操作相关信息
}, {
    timestamps: true
});

// 创建索引
operationHistorySchema.index({ username: 1, startTime: -1 });
operationHistorySchema.index({ operationType: 1, startTime: -1 });
operationHistorySchema.index({ startTime: -1 });

// 静态方法：导出操作类型配置
operationHistorySchema.statics.getOperationTypes = function() {
    return getAllOperationTypes();
};

operationHistorySchema.statics.getOperationTypeEnum = function() {
    return getAllOperationTypes();
};

// 虚拟字段：操作状态
operationHistorySchema.virtual('status').get(function() {
    if (this.failedCount === 0) return 'success';
    if (this.successCount === 0) return 'failed';
    return 'partial';
});

// 虚拟字段：格式化的持续时间
operationHistorySchema.virtual('formattedDuration').get(function() {
    if (!this.duration) return '未知';
    if (this.duration < 1000) return `${this.duration}ms`;
    if (this.duration < 60000) return `${(this.duration / 1000).toFixed(1)}s`;
    return `${(this.duration / 60000).toFixed(1)}min`;
});

// 设置toJSON选项以包含虚拟字段
operationHistorySchema.set('toJSON', { virtuals: true });
operationHistorySchema.set('toObject', { virtuals: true });

module.exports = mongoose.model('OperationHistory', operationHistorySchema);