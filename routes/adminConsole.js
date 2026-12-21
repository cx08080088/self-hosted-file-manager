/**
 * 管理员控制台路由
 * 提供实时监控所有用户操作的功能
 */

const mongoose = require('mongoose');
const express = require('express');
const router = express.Router();
const OperationHistory = require('../models/OperationHistory');
const { requireAdmin } = require('../middleware/enhancedPermissionMiddleware');

// 导入认证中间件 (已在enhancedPermissionMiddleware中定义)
// const { requireAuth } = require('../app'); // 已废弃，使用enhancedPermissionMiddleware中的版本

// 管理员控制台页面
router.get('/', requireAdmin(), (req, res) => {
    res.render('admin-console', { user: req.user });
});

/**
 * SSE (Server-Sent Events) 端点 - 实时推送操作记录
 * GET /admin/console/stream
 */
router.get('/stream', requireAdmin(), async (req, res) => {
    // 设置 SSE 响应头
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    console.log('[SSE] 管理员控制台连接建立:', req.user?.username);

    let isConnected = true;
    const lastStartTime = new Date(); // 使用时间戳作为过滤条件

    // 定时发送心跳保持连接
    const heartbeatInterval = setInterval(() => {
        if (isConnected) {
            res.write(':heartbeat\n\n');
        }
    }, 30000); // 每30秒发送一次心跳

    // 发送初始数据
    try {
        if (mongoose.connection.readyState !== 1) {
            console.warn('[SSE] MongoDB 未连接，跳过初始数据加载');
            res.write(`event: error\n`);
            res.write(`data: ${JSON.stringify({ type: 'error', message: '数据库未连接' })}\n\n`);
        } else {
            const initialOperations = await OperationHistory.find({})
                .sort({ startTime: -1 })
                .limit(50)
                .lean();

            res.write(`event: initial\n`);
            res.write(`data: ${JSON.stringify({ type: 'initial', operations: initialOperations })}\n\n`);
            console.log(`[SSE] 发送初始数据: ${initialOperations.length} 条记录`);

            // 设置起始时间戳
            if (initialOperations.length > 0) {
                lastStartTime.setTime(initialOperations[0].startTime.getTime());
            }
        }
    } catch (error) {
        console.error('[SSE] 发送初始数据失败:', error);
    }

    // 轮询检查新的操作记录
    const pollInterval = setInterval(async () => {
        if (!isConnected) {
            clearInterval(pollInterval);
            return;
        }

        if (mongoose.connection.readyState !== 1) {
            return; // 数据库未连接，静默跳过
        }

        try {
            // 使用时间戳而不是 ObjectId 来查询新记录
            const query = {};
            if (lastStartTime) {
                query.startTime = { $gt: lastStartTime };
            }

            const newOperations = await OperationHistory.find(query)
                .sort({ startTime: -1 })
                .limit(50)
                .lean();

            if (newOperations.length > 0) {
                res.write(`event: operations\n`);
                res.write(`data: ${JSON.stringify({ type: 'new', operations: newOperations })}\n\n`);
                console.log(`[SSE] 推送 ${newOperations.length} 条新记录`);

                // 更新起始时间戳
                lastStartTime.setTime(newOperations[0].startTime.getTime());
            }
        } catch (error) {
            console.error('[SSE] 轮询操作记录失败:', error);
        }
    }, 2000); // 每2秒轮询一次

    // 客户端断开连接时清理 - 使用更健壮的清理机制
    const cleanupIntervals = () => {
        if (isConnected) {
            isConnected = false;
            clearInterval(heartbeatInterval);
            clearInterval(pollInterval);
            console.log('[SSE] 连接已清理');
        }
    };

    req.on('close', () => {
        cleanupIntervals();
        console.log('[SSE] 管理员控制台连接断开');
    });

    req.on('end', () => {
        cleanupIntervals();
        console.log('[SSE] 管理员控制台连接结束');
    });

    // 监听响应关闭事件，确保清理
    req.on('error', () => {
        cleanupIntervals();
        console.log('[SSE] 管理员控制台连接错误');
    });
});

/**
 * 获取实时统计数据
 * GET /admin/console/stats
 */
router.get('/stats', requireAdmin(), async (req, res) => {
    try {
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({
                success: false,
                message: '数据库服务暂时不可用'
            });
        }

        const { minutes = 60 } = req.query;
        const timeRange = new Date(Date.now() - minutes * 60 * 1000);
        console.log('[Console Stats] 查询统计，时间范围:', timeRange, '用户:', req.session?.user?.username || req.session?.username);

        // 统计时间范围内的操作
        const stats = {
            timeRange: `${minutes}分钟`,
            total: 0,
            byType: {},
            byUser: {},
            byStatus: { success: 0, failed: 0, partial: 0 },
            recent: []
        };

        try {
            // 聚合统计数据
            const aggregation = await OperationHistory.aggregate([
                {
                    $match: { startTime: { $gte: timeRange } }
                },
                {
                    $group: {
                        _id: '$operationType',
                        count: { $sum: 1 },
                        success: { $sum: { $cond: [{ $eq: ['$failedCount', 0] }, 1, 0] } },
                        failed: { $sum: { $cond: [{ $eq: ['$successCount', 0] }, 1, 0] } }
                    }
                }
            ]);

            console.log('[Console Stats] 聚合查询结果:', aggregation.length, '条');
            stats.total = aggregation.reduce((sum, item) => sum + item.count, 0);

            // 按操作类型统计
            aggregation.forEach(item => {
                stats.byType[item._id] = {
                    count: item.count,
                    success: item.success,
                    failed: item.failed
                };
            });
        } catch (aggregationError) {
            console.error('[Console Stats] 聚合查询失败:', aggregationError.message);
            // 使用简单查询替代
            const allOperations = await OperationHistory.find({
                startTime: { $gte: timeRange }
            }).lean();
            stats.total = allOperations.length;
            allOperations.forEach(op => {
                if (!stats.byType[op.operationType]) {
                    stats.byType[op.operationType] = { count: 0, success: 0, failed: 0 };
                }
                stats.byType[op.operationType].count++;
                if (op.failedCount === 0) stats.byType[op.operationType].success++;
                if (op.successCount === 0) stats.byType[op.operationType].failed++;
            });
        }

        try {
            // 获取最近的操作
            stats.recent = await OperationHistory.find({
                startTime: { $gte: timeRange }
            })
                .sort({ startTime: -1 })
                .limit(20)
                .lean();
            console.log('[Console Stats] 最近操作:', stats.recent.length, '条');

            // 按用户统计
            const userStats = await OperationHistory.aggregate([
                {
                    $match: { startTime: { $gte: timeRange } }
                },
                {
                    $group: {
                        _id: '$username',
                        count: { $sum: 1 },
                        operations: { $push: '$operationType' }
                    }
                },
                {
                    $sort: { count: -1 }
                },
                {
                    $limit: 10
                }
            ]);

            userStats.forEach(item => {
                stats.byUser[item._id] = {
                    count: item.count,
                    operations: item.operations
                };
            });
        } catch (recentError) {
            console.error('[Console Stats] 获取最近操作失败:', recentError.message);
        }

        // 按状态统计
        stats.recent.forEach(op => {
            if (op.failedCount === 0) stats.byStatus.success++;
            else if (op.successCount === 0) stats.byStatus.failed++;
            else stats.byStatus.partial++;
        });

        console.log('[Console Stats] 统计完成，总数:', stats.total);
        res.json({
            success: true,
            data: stats
        });
    } catch (error) {
        console.error('[Console Stats] 获取实时统计失败:', error);
        console.error('[Console Stats] 错误堆栈:', error.stack);
        res.status(500).json({
            success: false,
            message: '获取统计数据失败',
            error: error.message
        });
    }
});

/**
 * 全文搜索操作记录
 * GET /admin/console/search
 */
router.get('/search', requireAdmin(), async (req, res) => {
    try {
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({
                success: false,
                message: '数据库服务暂时不可用'
            });
        }

        const {
            page = 1,
            limit = 50,
            search,
            operationType,
            username,
            status,
            startDate,
            endDate
        } = req.query;

        const query = {};

        // 全文搜索
        if (search) {
            const searchRegex = new RegExp(search, 'i');
            query.$or = [
                { operationDescription: searchRegex },
                { sourcePath: searchRegex },
                { targetPath: searchRegex },
                { username: searchRegex }
            ];
        }

        if (operationType) query.operationType = operationType;
        if (username) query.username = username;
        if (status) {
            if (status === 'success') query.failedCount = 0;
            else if (status === 'failed') query.successCount = 0;
            else if (status === 'partial') {
                query.$and = [{ failedCount: { $gt: 0 } }, { successCount: { $gt: 0 } }];
            }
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
                .limit(parseInt(limit))
                .lean(),
            OperationHistory.countDocuments(query)
        ]);

        res.json({
            success: true,
            data: {
                operations,
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total,
                    totalPages: Math.ceil(total / limit)
                }
            }
        });
    } catch (error) {
        console.error('搜索操作记录失败:', error);
        res.status(500).json({
            success: false,
            message: '搜索操作记录失败',
            error: error.message
        });
    }
});

/**
 * 获取操作历史列表
 * GET /admin/console/operations
 */
router.get('/operations', requireAdmin(), async (req, res) => {
    try {
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({
                success: false,
                message: '数据库服务暂时不可用'
            });
        }

        const {
            page = 1,
            limit = 50,
            operationType,
            username,
            status,
            path,
            startDate,
            endDate
        } = req.query;

        const query = {};

        if (operationType) query.operationType = operationType;
        if (username) query.username = username;
        if (status) {
            if (status === 'success') query.failedCount = 0;
            else if (status === 'failed') query.successCount = 0;
            else if (status === 'partial') {
                query.$and = [{ failedCount: { $gt: 0 } }, { successCount: { $gt: 0 } }];
            }
        }
        if (path) {
            const pathRegex = new RegExp(path, 'i');
            query.$or = [
                { sourcePath: pathRegex },
                { targetPath: pathRegex },
                { operationDescription: pathRegex }
            ];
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
                .limit(parseInt(limit))
                .lean(),
            OperationHistory.countDocuments(query)
        ]);

        res.json({
            success: true,
            data: {
                operations,
                pagination: {
                    page: parseInt(page),
                    limit: parseInt(limit),
                    total,
                    totalPages: Math.ceil(total / limit)
                }
            }
        });
    } catch (error) {
        console.error('获取操作历史失败:', error);
        res.status(500).json({
            success: false,
            message: '获取操作历史失败',
            error: error.message
        });
    }
});

/**
 * 获取操作详情
 * GET /admin/console/operations/:id
 */
router.get('/operations/:id', requireAdmin(), async (req, res) => {
    try {
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({
                success: false,
                message: '数据库服务暂时不可用'
            });
        }

        const operation = await OperationHistory.findById(req.params.id).lean();
        
        if (!operation) {
            return res.status(404).json({
                success: false,
                message: '操作记录不存在'
            });
        }

        res.json({
            success: true,
            data: operation
        });
    } catch (error) {
        console.error('获取操作详情失败:', error);
        res.status(500).json({
            success: false,
            message: '获取操作详情失败',
            error: error.message
        });
    }
});

/**
 * 获取图表数据
 * GET /admin/console/charts
 */
router.get('/charts', requireAdmin(), async (req, res) => {
    try {
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({
                success: false,
                message: '数据库服务暂时不可用'
            });
        }

        const { range = 'hour' } = req.query;

        // 计算时间范围
        const now = new Date();
        let startDate, interval, format;
        let labels = [];

        switch (range) {
            case 'hour':
                startDate = new Date(now - 60 * 60 * 1000); // 1小时前
                interval = 5 * 60 * 1000; // 5分钟
                format = (d) => `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
                for (let i = 60; i >= 0; i -= 5) {
                    const d = new Date(now - i * 60 * 1000);
                    labels.push(format(d));
                }
                break;
            case 'day':
                startDate = new Date(now - 24 * 60 * 60 * 1000); // 24小时前
                interval = 60 * 60 * 1000; // 1小时
                format = (d) => `${d.getHours().toString().padStart(2, '0')}:00`;
                for (let i = 24; i >= 0; i--) {
                    const d = new Date(now - i * 60 * 60 * 1000);
                    labels.push(format(d));
                }
                break;
            case 'week':
                startDate = new Date(now - 7 * 24 * 60 * 60 * 1000); // 7天前
                interval = 24 * 60 * 60 * 1000; // 1天
                format = (d) => `${d.getMonth() + 1}/${d.getDate()}`;
                for (let i = 7; i >= 0; i--) {
                    const d = new Date(now - i * 24 * 60 * 60 * 1000);
                    labels.push(format(d));
                }
                break;
            default:
                startDate = new Date(now - 60 * 60 * 1000);
                interval = 5 * 60 * 1000;
                format = (d) => `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}`;
                for (let i = 60; i >= 0; i -= 5) {
                    const d = new Date(now - i * 60 * 1000);
                    labels.push(format(d));
                }
        }

        // 获取趋势数据 - 分别统计成功和失败
        const successData = new Array(labels.length).fill(0);
        const failedData = new Array(labels.length).fill(0);

        const trendOperations = await OperationHistory.find({
            startTime: { $gte: startDate }
        }).lean();

        trendOperations.forEach(op => {
            const index = Math.floor((now - op.startTime) / interval);
            if (index >= 0 && index < labels.length) {
                const dataIndex = labels.length - 1 - index;
                if (op.failedCount > 0) {
                    failedData[dataIndex]++;
                } else {
                    successData[dataIndex]++;
                }
            }
        });

        // 获取类型分布数据
        const typeData = await OperationHistory.aggregate([
            {
                $match: { startTime: { $gte: startDate } }
            },
            {
                $group: {
                    _id: '$operationType',
                    count: { $sum: 1 },
                    success: { $sum: { $cond: [{ $eq: ['$failedCount', 0] }, 1, 0] } },
                    failed: { $sum: { $cond: [{ $gt: ['$failedCount', 0] }, 1, 0] } }
                }
            },
            {
                $sort: { count: -1 }
            }
        ]);

        const typeDistribution = {};
        typeData.forEach(item => {
            typeDistribution[item._id] = {
                count: item.count,
                success: item.success,
                failed: item.failed
            };
        });

        res.json({
            success: true,
            data: {
                trend: {
                    labels,
                    success: successData,
                    failed: failedData
                },
                type: typeDistribution
            }
        });
    } catch (error) {
        console.error('获取图表数据失败:', error);
        res.status(500).json({
            success: false,
            message: '获取图表数据失败',
            error: error.message
        });
    }
});

/**
 * 获取用户列表
 * GET /admin/console/users
 */
router.get('/users', requireAdmin(), async (req, res) => {
    try {
        if (mongoose.connection.readyState !== 1) {
            return res.status(503).json({
                success: false,
                message: '数据库服务暂时不可用'
            });
        }

        // 获取有操作记录的用户列表
        const users = await OperationHistory.aggregate([
            {
                $group: {
                    _id: '$username',
                    lastActivity: { $max: '$startTime' },
                    operationCount: { $sum: 1 }
                }
            },
            {
                $sort: { lastActivity: -1 }
            }
        ]);

        res.json({
            success: true,
            data: users
        });
    } catch (error) {
        console.error('获取用户列表失败:', error);
        res.status(500).json({
            success: false,
            message: '获取用户列表失败',
            error: error.message
        });
    }
});

module.exports = router;
