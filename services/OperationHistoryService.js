const OperationHistory = require('../models/OperationHistory');
const mongoose = require('mongoose');

// MongoDB 可能建立了连接但未通过认证（--auth 且 URI 未带凭据）。
// 一旦检测到授权失败就关闭审计写入，避免每次文件操作都刷错误日志。
let historyDisabled = false;

// 检查MongoDB连接状态
function isDatabaseConnected() {
  return !historyDisabled && mongoose.connection.readyState === 1; // 1 表示已连接
}

class OperationHistoryService {
    /**
     * 创建新的操作历史记录
     */
    static async createOperation(data) {
        // 检查数据库连接状态，如果未连接则直接返回null而不抛出错误
        if (!isDatabaseConnected()) {
            console.warn('MongoDB未连接，跳过操作历史记录创建');
            return null;
        }
        
        try {
            const operation = new OperationHistory({
                username: data.username,
                operationType: data.operationType,
                operationDescription: data.operationDescription,
                items: data.items || [],
                sourcePath: data.sourcePath,
                targetPath: data.targetPath,
                itemCount: data.itemCount || 0,
                successCount: data.successCount || 0,
                failedCount: data.failedCount || 0,
                startTime: data.startTime || new Date(),
                endTime: data.endTime,
                duration: data.duration,
                ipAddress: data.ipAddress,
                userAgent: data.userAgent,
                sessionId: data.sessionId,
                metadata: data.metadata || {}
            });

            await operation.save();
            return operation;
        } catch (error) {
            // 未授权/认证失败时永久降级：文件操作本身不依赖操作历史
            if (error && (error.code === 13 || /auth|Unauthorized|requires authentication/i.test(error.message || ''))) {
              historyDisabled = true;
              console.warn('[OperationHistory] MongoDB 未授权，已禁用操作历史（文件读写不受影响）');
            } else {
              console.error('创建操作历史记录失败:', error.message);
            }
            // 不抛出错误，避免影响主流程
            return null;
        }
    }

    /**
     * 开始操作时创建记录
     */
    static async startOperation(req, operationType, operationDescription, items = [], options = {}) {
        // 审计不可用时返回空占位，避免调用方读取 _id 抛 TypeError
        if (!isDatabaseConnected()) {
            console.warn('MongoDB未连接，跳过操作历史记录创建');
            return { _id: null, disabled: true };
        }
        
        console.log('MongoDB已连接，开始创建操作历史记录');
        
        const startTime = new Date();
        
        const operation = await this.createOperation({
            username: req.user?.username || 'anonymous',
            operationType,
            operationDescription,
            sourcePath: options.sourcePath || '',
            targetPath: options.targetPath || '',
            items: items.map(item => ({
                name: item.name || '',
                type: item.type || 'file',
                path: item.path || '',
                size: item.size || 0,
                status: 'pending'  // 使用 'pending' 作为初始状态，表示待处理
            })),
            itemCount: items.length,
            startTime,
            ipAddress: req.ip || req.connection.remoteAddress,
            userAgent: req.get('User-Agent'),
            sessionId: req.sessionID
        });

        // 审计不可用时返回空占位，避免调用方读取 _id 抛出 TypeError
        return operation || { _id: null, disabled: true };
    }

    /**
     * 完成操作时更新记录
     */
    static async completeOperation(operationId, results) {
        // 检查数据库连接状态，如果未连接则直接返回null
        if (!isDatabaseConnected()) {
            console.warn('MongoDB未连接，跳过操作历史记录更新');
            return null;
        }
        
        console.log('MongoDB已连接，开始更新操作历史记录', { operationId, results });
        
        // 如果operationId为空，直接返回
        if (!operationId) {
            console.warn('操作ID为空，跳过操作历史记录更新');
            return null;
        }
        
        try {
            const operation = await OperationHistory.findById(operationId);
            if (!operation) return null;

            const endTime = new Date();
            const duration = endTime - operation.startTime;

            // 更新项目状态
            const successItems = results.success || [];
            const failedItems = results.failed || [];

            operation.items.forEach(item => {
                const successItem = successItems.find(si => si.name === item.name);
                const failedItem = failedItems.find(fi => fi.name === item.name);

                if (successItem) {
                    item.status = 'success';
                } else if (failedItem) {
                    item.status = 'failed';
                    item.error = failedItem.reason || failedItem.error || '未知错误';
                }
            });

            operation.successCount = successItems.length;
            operation.failedCount = failedItems.length;
            operation.endTime = endTime;
            operation.duration = duration;

            // 添加结果到元数据
            if (!operation.metadata) {
                operation.metadata = {};
            }
            operation.metadata.results = results;

            await operation.save();
            return operation;
        } catch (error) {
            console.error('更新操作历史记录失败:', error);
            // 不抛出错误，避免影响主流程
            return null;
        }
    }

    /**
     * 获取用户的操作历史
     */
    static async getUserOperations(username, options = {}) {
        // 检查数据库连接状态，如果未连接则返回空结果
        if (!isDatabaseConnected()) {
            console.warn('MongoDB未连接，返回空的操作历史记录');
            return {
                operations: [],
                total: 0,
                page: 1,
                limit: 20,
                totalPages: 0
            };
        }
        
        const {
            page = 1,
            limit = 20,
            operationType,
            startDate,
            endDate
        } = options;

        const query = { username };

        if (operationType) {
            query.operationType = operationType;
        }

        if (startDate || endDate) {
            query.startTime = {};
            if (startDate) query.startTime.$gte = new Date(startDate);
            if (endDate) query.startTime.$lte = new Date(endDate);
        }

        const skip = (page - 1) * limit;

        const [operations, total] = await Promise.all([
            OperationHistory.find(query)
                .sort({ startTime: -1 })
                .skip(skip)
                .limit(limit)
                .lean(),
            OperationHistory.countDocuments(query)
        ]);

        return {
            operations,
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit)
        };
    }

    /**
     * 获取操作统计信息
     */
    static async getOperationStats(username, days = 30) {
        // 检查数据库连接状态，如果未连接则返回空结果
        if (!isDatabaseConnected()) {
            console.warn('MongoDB未连接，返回空的操作统计信息');
            return {
                username,
                period: `${days}天`,
                totalOperations: 0,
                operationStats: []
            };
        }
        
        const startDate = new Date();
        startDate.setDate(startDate.getDate() - days);

        const pipeline = [
            {
                $match: {
                    username,
                    startTime: { $gte: startDate }
                }
            },
            {
                $group: {
                    _id: '$operationType',
                    count: { $sum: 1 },
                    successCount: {
                        $sum: { $cond: [{ $eq: ['$failedCount', 0] }, 1, 0] }
                    },
                    totalItems: { $sum: '$itemCount' },
                    successItems: { $sum: '$successCount' },
                    avgDuration: { $avg: '$duration' }
                }
            },
            {
                $sort: { count: -1 }
            }
        ];

        const stats = await OperationHistory.aggregate(pipeline);

        return {
            username,
            period: `${days}天`,
            totalOperations: stats.reduce((sum, stat) => sum + stat.count, 0),
            operationStats: stats
        };
    }

    /**
     * 清理旧的操作历史记录
     */
    static async cleanupOldRecords(daysToKeep = 90) {
        // 检查数据库连接状态，如果未连接则直接返回
        if (!isDatabaseConnected()) {
            console.warn('MongoDB未连接，跳过旧操作历史记录清理');
            return 0;
        }
        
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

        const result = await OperationHistory.deleteMany({
            startTime: { $lt: cutoffDate }
        });

        console.log(`清理了 ${result.deletedCount} 条超过 ${daysToKeep} 天的操作历史记录`);
        return result.deletedCount;
    }

    /**
     * 批量记录操作
     */
    static async batchRecordOperations(operations) {
        // 检查数据库连接状态，如果未连接则直接返回
        if (!isDatabaseConnected()) {
            console.warn('MongoDB未连接，跳过批量操作历史记录创建');
            return [];
        }
        
        try {
            const result = await OperationHistory.insertMany(operations);
            return result;
        } catch (error) {
            console.error('批量创建操作历史记录失败:', error);
            // 不抛出错误，避免影响主流程
            return [];
        }
    }
}

module.exports = OperationHistoryService;