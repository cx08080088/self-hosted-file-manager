const express = require('express');
const router = express.Router();
const OperationHistoryService = require('../services/OperationHistoryService');
const { exportConfig } = require('../utils/operationTypes');

// 获取操作类型配置
router.get('/types', (req, res) => {
    res.json({
        success: true,
        data: exportConfig()
    });
});

// 获取操作历史记录
router.get('/', async (req, res) => {
    try {
    const _username = req.user?.username || 'anonymous';
        const {
            page = 1,
            limit = 20,
            operationType,
            startDate,
            endDate
        } = req.query;

        // 记录请求参数（调试用）
        console.log('[操作历史] 查询参数:', { 
            username: _username,
            page,
            limit,
            operationType: operationType || '全部',
            startDate: startDate || '未设置',
            endDate: endDate || '未设置'
        });

    const result = await OperationHistoryService.getUserOperations(_username, {
            page: parseInt(page),
            limit: parseInt(limit),
            operationType, // 如果为空字符串，表示全部类型
            startDate,
            endDate
        });

        res.json({
            success: true,
            operations: result.operations, // 明确返回 operations
            records: result.operations, // 兼容 records 字段名
            total: result.total,
            totalPages: result.totalPages,
            page: result.page,
            limit: result.limit
        });
    } catch (error) {
        console.error('获取操作历史失败:', error);
        res.status(500).json({
            success: false,
            message: '获取操作历史失败: ' + error.message
        });
    }
});

// 获取操作统计信息
router.get('/stats', async (req, res) => {
    try {
    const _username = req.user?.username || 'anonymous';
        const { days = 30, operationType, startDate, endDate } = req.query;

        // 记录请求参数（调试用）
        console.log('[操作历史] 统计参数:', { 
            username: _username,
            days,
            operationType: operationType || '全部',
            startDate: startDate || '未设置',
            endDate: endDate || '未设置'
        });

        // 使用自定义查询获取统计数据
        const OperationHistory = require('../models/OperationHistory');
    const query = { username: _username };

        // 添加操作类型筛选
        if (operationType) {
            query.operationType = operationType;
        }

        // 添加日期筛选
        if (startDate || endDate) {
            query.startTime = {};
            if (startDate) query.startTime.$gte = new Date(startDate);
            if (endDate) {
                const endDateObj = new Date(endDate);
                endDateObj.setHours(23, 59, 59, 999);
                query.startTime.$lte = endDateObj;
            }
        }

        // 查询最近 N 天的数据
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - parseInt(days));
        if (!query.startTime) query.startTime = {};
        if (!query.startTime.$gte) query.startTime.$gte = cutoffDate;

        // 统计数据
        const [totalCount, todayCount, operationTypeStats] = await Promise.all([
            OperationHistory.countDocuments(query),
            OperationHistory.countDocuments({
                ...query,
                startTime: {
                    $gte: new Date(new Date().setHours(0, 0, 0, 0))
                }
            }),
            OperationHistory.aggregate([
                { $match: query },
                {
                    $group: {
                        _id: '$operationType',
                        count: { $sum: 1 }
                    }
                }
            ])
        ]);

        res.json({
            success: true,
            totalOperations: totalCount,
            total: totalCount,
            today: todayCount,
            todayOperations: todayCount,
            userOperations: totalCount,
            systemOperations: 0, // 暂无系统操作统计
            operationStats: operationTypeStats
        });
    } catch (error) {
        console.error('获取操作统计失败:', error);
        res.status(500).json({
            success: false,
            message: '获取操作统计失败: ' + error.message
        });
    }
});

// 获取单个操作详情
router.get('/:id', async (req, res) => {
    try {
    const { id } = req.params;

        const OperationHistory = require('../models/OperationHistory');
        const operation = await OperationHistory.findOne({
            _id: id,
            username: req.user?.username || 'anonymous'
        }).lean();

        if (!operation) {
            return res.status(404).json({
                success: false,
                message: '操作记录不存在'
            });
        }

        res.json({
            success: true,
            operation
        });
    } catch (error) {
        console.error('获取操作详情失败:', error);
        res.status(500).json({
            success: false,
            message: '获取操作详情失败: ' + error.message
        });
    }
});

// 删除操作历史记录（管理员功能）
router.delete('/:id', async (req, res) => {
    try {
    const { id } = req.params;

        // 检查是否为管理员（简化检查，实际应该有权限系统）
        if (!req.user || req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: '没有权限删除操作记录'
            });
        }

        const OperationHistory = require('../models/OperationHistory');
        const result = await OperationHistory.deleteOne({
            _id: id
        });

        if (result.deletedCount === 0) {
            return res.status(404).json({
                success: false,
                message: '操作记录不存在'
            });
        }

        res.json({
            success: true,
            message: '操作记录已删除'
        });
    } catch (error) {
        console.error('删除操作记录失败:', error);
        res.status(500).json({
            success: false,
            message: '删除操作记录失败: ' + error.message
        });
    }
});

// 清理旧记录（管理员功能）
router.post('/cleanup', async (req, res) => {
    try {
        const { daysToKeep = 90 } = req.body;

        // 检查是否为管理员
        if (!req.user || req.user.role !== 'admin') {
            return res.status(403).json({
                success: false,
                message: '没有权限清理操作记录'
            });
        }

        const deletedCount = await OperationHistoryService.cleanupOldRecords(daysToKeep);

        res.json({
            success: true,
            message: `已清理 ${deletedCount} 条超过 ${daysToKeep} 天的操作记录`
        });
    } catch (error) {
        console.error('清理操作记录失败:', error);
        res.status(500).json({
            success: false,
            message: '清理操作记录失败: ' + error.message
        });
    }
});

// 清空所有操作历史记录
router.delete('/', async (req, res) => {
    try {
    const _username = req.user?.username || 'anonymous';

        // 用户只能清空自己的操作历史，管理员可以清空所有
        const OperationHistory = require('../models/OperationHistory');
        let deleteQuery;
        
        if (req.user && req.user.role === 'admin') {
            // 管理员可以清空所有记录
            deleteQuery = {};
        } else {
            // 普通用户只能清空自己的记录
            deleteQuery = { username: _username };
        }

        const result = await OperationHistory.deleteMany(deleteQuery);

        res.json({
            success: true,
            message: `已清空 ${result.deletedCount} 条操作历史记录`,
            deletedCount: result.deletedCount
        });
    } catch (error) {
        console.error('清空操作历史失败:', error);
        res.status(500).json({
            success: false,
            message: '清空操作历史失败: ' + error.message
        });
    }
});

module.exports = router;