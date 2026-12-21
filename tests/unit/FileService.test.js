/**
 * FileService 单元测试
 *
 * 测试文件服务的基本功能：
 * - 文件上传处理
 * - 文件下载准备
 * - 文件删除处理
 * - 文件重命名处理
 * - 文件详情获取
 *
 * @author 文件管理系统开发团队
 * @version 1.0.0
 * @since 2024-01-01
 */

const fs = require('fs-extra');
const path = require('path');
const FileService = require('../../services/FileService');

// Mock 依赖
jest.mock('fs-extra');
jest.mock('../../utils/permissions');
jest.mock('../../utils/path-manager');
jest.mock('../../services/RedisCacheManager');

const { hasPermission } = require('../../utils/permissions');
const pathManager = require('../../utils/path-manager');
const RedisCacheManager = require('../../services/RedisCacheManager');

describe('FileService', () => {
  let fileService;
  let mockUser;
  let mockFiles;
  let mockBody;

  beforeEach(() => {
    // 重置所有mock
    jest.clearAllMocks();

    // 创建服务实例
    fileService = new FileService();

    // 模拟用户
    mockUser = {
      username: 'testuser',
      role: 'user'
    };

    // 模拟文件
    mockFiles = [
      {
        originalname: 'test.txt',
        path: '/tmp/upload/test.txt',
        size: 1024
      }
    ];

    // 模拟请求体
    mockBody = {
      path: 'root'
    };

    // 模拟权限检查
    hasPermission.mockReturnValue(true);

    // 模拟路径映射
    pathManager.mapClientToServer.mockImplementation((clientPath) => {
      if (clientPath === 'client/path') return '/server/path';
      if (clientPath === 'client/test.pdf') return '/server/test.pdf';
      if (clientPath === 'client/path' && mockBody?.path === 'root') return '/server/path';
      return clientPath.replace('client/', '/server/');
    });
    
    pathManager.mapServerToClient.mockImplementation((serverPath) => {
      if (serverPath === '/server/path') return 'client/path';
      return serverPath.replace('/server/', 'client/');
    });
    
    // 模拟目录配置
    pathManager.config = {
      directoryMappings: {
        root: {
          path: '/mnt/usb-archive/',
          displayName: '系统根目录',
          icon: '🖥️',
          color: '#dc3545',
          description: '完整的文件系统访问权限',
          type: 'system'
        }
      },
      defaultDirectories: ['/mnt/usb-archive/Public'],
      systemDirectories: ['/mnt/usb-archive/'],
      autoCreateDirectories: ['/mnt/usb-archive/Public'],
      settings: {
        autoCreateMissing: true,
        validatePaths: true,
        allowCustomDirectories: true,
        maxDirectoryDepth: 5,
        allowedDriveLetters: ['E']
      }
    };
  });

  describe('processFileUpload', () => {
    test('应该成功处理文件上传', async () => {
      // 模拟文件系统操作
      fs.existsSync.mockReturnValue(false);
      fs.ensureDirSync.mockImplementation(() => {});
      fs.move.mockResolvedValue();

      const result = await fileService.processFileUpload(mockFiles, mockBody, mockUser);

      expect(result.successCount).toBe(1);
      expect(result.errorCount).toBe(0);
      expect(result.message).toContain('上传完成');
      expect(fs.ensureDirSync).toHaveBeenCalled();
      expect(fs.move).toHaveBeenCalled();
    });

    test('应该处理文件上传时的权限错误', async () => {
      hasPermission.mockReturnValue(false);

      await expect(fileService.processFileUpload(mockFiles, mockBody, mockUser))
        .rejects.toThrow('无权在该目录上传文件');
    });

    test('应该处理空文件数组', async () => {
      await expect(fileService.processFileUpload([], mockBody, mockUser))
        .rejects.toThrow('没有上传文件');
    });

    test('应该处理无效用户', async () => {
      await expect(fileService.processFileUpload(mockFiles, mockBody, null))
        .rejects.toThrow('用户未认证');
    });
  });

  describe('prepareFileDownload', () => {
    test('应该成功准备文件下载', async () => {
      const mockStats = {
        size: 1024,
        isDirectory: () => false
      };

      fs.existsSync.mockReturnValue(true);
      fs.statSync.mockReturnValue(mockStats);

      // 临时修改mock以返回正确的文件名
      const originalMapClientToServer = pathManager.mapClientToServer;
      pathManager.mapClientToServer.mockImplementation((clientPath) => {
        if (clientPath === 'client/path') {
          return '/server/path/test.txt'; // 确保返回包含文件名的完整路径
        }
        return clientPath;
      });

      const result = await fileService.prepareFileDownload('client/path', mockUser);

      expect(result.filePath).toBe('/server/path/test.txt');
      expect(result.fileName).toBe('test.txt');
      expect(result.size).toBe(1024);
      expect(fs.existsSync).toHaveBeenCalledWith('/server/path/test.txt');
      expect(fs.statSync).toHaveBeenCalledWith('/server/path/test.txt');
      
      // 恢复原始mock
      pathManager.mapClientToServer = originalMapClientToServer;
    });

    test('应该拒绝下载目录', async () => {
      const mockStats = {
        size: 0,
        isDirectory: () => true
      };

      fs.existsSync.mockReturnValue(true);
      fs.statSync.mockReturnValue(mockStats);

      await expect(fileService.prepareFileDownload('client/path', mockUser))
        .rejects.toThrow('暂不支持直接下载目录');
    });

    test('应该处理不存在的文件', async () => {
      fs.existsSync.mockReturnValue(false);

      await expect(fileService.prepareFileDownload('client/path', mockUser))
        .rejects.toThrow('文件不存在');
    });
  });

  describe('processFileDeletion', () => {
    test('应该成功处理文件删除', async () => {
      const items = [{ name: 'test.txt', type: 'file' }];

      fs.unlink.mockResolvedValue();

      const result = await fileService.processFileDeletion(items, 'client/base', mockUser);

      expect(result.successCount).toBe(1);
      expect(result.errorCount).toBe(0);
      expect(result.message).toBe('删除成功');
      expect(fs.unlink).toHaveBeenCalled();
    });

    test('应该成功处理目录删除', async () => {
      const items = [{ name: 'testdir', type: 'directory' }];

      fs.remove.mockResolvedValue();

      const result = await fileService.processFileDeletion(items, 'client/base', mockUser);

      expect(result.successCount).toBe(1);
      expect(result.errorCount).toBe(0);
      expect(fs.remove).toHaveBeenCalled();
    });

    test('应该处理删除权限错误', async () => {
      const items = [{ name: 'test.txt', type: 'file' }];

      hasPermission.mockReturnValue(false);

      const result = await fileService.processFileDeletion(items, 'client/base', mockUser);

      expect(result.successCount).toBe(0);
      expect(result.errorCount).toBe(1);
      expect(result.errors).toContain('test.txt: 无删除权限');
    });
  });

  describe('processFileRename', () => {
    test('应该成功重命名文件', async () => {
      fs.existsSync.mockReturnValue(true);
      fs.statSync.mockReturnValue({ isDirectory: () => false });
      fs.renameSync.mockImplementation(() => {});

      // 临时修改mock以正确处理新路径检查
      const originalExistsSync = fs.existsSync;
      fs.existsSync.mockImplementation((path) => {
        // 如果是新路径（包含newname），返回false（不存在）
        if (path.includes('newname.txt')) {
          return false;
        }
        // 其他情况使用原始mock
        return originalExistsSync(path);
      });

      const result = await fileService.processFileRename('client/path', 'newname.txt', mockUser);

      expect(result.message).toBe('重命名成功');
      expect(result.newName).toBe('newname.txt');
      expect(fs.renameSync).toHaveBeenCalled();
      
      // 恢复原始mock
      fs.existsSync = originalExistsSync;
    });

    test('应该保留文件扩展名', async () => {
      fs.existsSync.mockReturnValue(true);
      fs.statSync.mockReturnValue({ 
        isDirectory: () => false,
        ext: '.txt'  // 确保有扩展名信息
      });
      fs.renameSync.mockImplementation(() => {});

      // 临时修改mock以正确处理路径映射和扩展名保留
      const originalMapClientToServer = pathManager.mapClientToServer;
      pathManager.mapClientToServer.mockImplementation((clientPath) => {
        if (clientPath === 'client/path') {
          return '/server/path/test.txt'; // 返回包含扩展名的完整路径
        }
        return clientPath;
      });

      const result = await fileService.processFileRename('client/path', 'newname', mockUser);

      expect(result.newName).toBe('newname.txt');
      
      // 恢复原始mock
      pathManager.mapClientToServer = originalMapClientToServer;
    });

    test('应该处理文件已存在的错误', async () => {
      fs.existsSync.mockReturnValue(true);
      fs.statSync.mockReturnValue({ isDirectory: () => false });

      // 临时修改mock以模拟目标文件已存在
      const originalExistsSync = fs.existsSync;
      fs.existsSync.mockImplementation((path) => {
        // 如果是新路径（包含existing），返回true（已存在）
        if (path.includes('existing.txt')) {
          return true;
        }
        // 其他情况使用原始mock
        return originalExistsSync(path);
      });

      await expect(fileService.processFileRename('client/path', 'existing.txt', mockUser))
        .rejects.toThrow('目标名称已存在');
      
      // 恢复原始mock
      fs.existsSync = originalExistsSync;
    });
  });

  describe('getFileDetails', () => {
    test('应该成功获取文件详情', async () => {
      const mockStats = {
        size: 1024,
        mtime: new Date(),
        birthtime: new Date(),
        isDirectory: () => false
      };

      fs.existsSync.mockReturnValue(true);
      fs.statSync.mockReturnValue(mockStats);

      const result = await fileService.getFileDetails('client/path', mockUser);

      expect(result.name).toBeDefined();
      expect(result.type).toBe('file');
      expect(result.size).toBe(1024);
      expect(result.canDownload).toBe(true);
      expect(result.permissions).toBeDefined();
    });

    test('应该正确识别目录类型', async () => {
      const mockStats = {
        size: 0,
        mtime: new Date(),
        birthtime: new Date(),
        isDirectory: () => true
      };

      fs.existsSync.mockReturnValue(true);
      fs.statSync.mockReturnValue(mockStats);

      const result = await fileService.getFileDetails('client/path', mockUser);

      expect(result.type).toBe('directory');
      expect(result.fileIcon).toBe('folder');
    });

    test('应该正确识别文件类型', async () => {
      const mockStats = {
        size: 1024,
        mtime: new Date(),
        birthtime: new Date(),
        isDirectory: () => false
      };

      fs.existsSync.mockReturnValue(true);
      fs.statSync.mockReturnValue(mockStats);

      // 临时修改mock以返回正确的PDF文件路径
      const originalMapClientToServer = pathManager.mapClientToServer;
      pathManager.mapClientToServer.mockImplementation((clientPath) => {
        if (clientPath === 'client/test.pdf') {
          return '/server/test.pdf'; // 确保PDF扩展名被保留
        }
        return clientPath;
      });

      // 测试PDF文件
      const result = await fileService.getFileDetails('client/test.pdf', mockUser);
      
      expect(result.fileType).toBe('PDF文档');
      expect(result.fileIcon).toBe('pdf');
      
      // 恢复原始mock
      pathManager.mapClientToServer = originalMapClientToServer;
    });
  });

  describe('createFolder', () => {
    test('应该成功创建文件夹', async () => {
      fs.existsSync.mockReturnValue(false);
      fs.ensureDirSync.mockImplementation(() => {});

      // 临时修改mock以返回正确的路径格式
      const originalMapClientToServer = pathManager.mapClientToServer;
      pathManager.mapClientToServer.mockImplementation((clientPath) => {
        if (clientPath === 'client/path') {
          return '/server/path'; // 返回客户端路径映射的服务器路径
        }
        return clientPath;
      });

      const result = await fileService.createFolder('newfolder', 'client/path', mockUser);

      expect(result.message).toBe('文件夹创建成功');
      expect(result.folderPath).toBe('/server/path/newfolder');
      expect(fs.ensureDirSync).toHaveBeenCalledWith('/server/path/newfolder');
      
      // 恢复原始mock
      pathManager.mapClientToServer = originalMapClientToServer;
    });

    test('应该处理文件夹已存在的错误', async () => {
      fs.existsSync.mockReturnValue(true);

      await expect(fileService.createFolder('existing', 'client/path', mockUser))
        .rejects.toThrow('文件夹已存在');
    });

    test('应该验证文件夹名称', async () => {
      await expect(fileService.createFolder('invalid@name', 'client/path', mockUser))
        .rejects.toThrow('文件夹名称包含非法字符');
    });
  });

  describe('cleanupTempFiles', () => {
    test('应该清理临时文件', async () => {
      const mockFiles = [
        { path: '/tmp/file1.txt' },
        { path: '/tmp/file2.txt' }
      ];

      fs.existsSync.mockReturnValue(true);
      fs.unlink.mockResolvedValue();

      await fileService.cleanupTempFiles(mockFiles);

      expect(fs.unlink).toHaveBeenCalledTimes(2);
    });

    test('应该处理清理过程中的错误', async () => {
      const mockFiles = [{ path: '/tmp/file1.txt' }];

      fs.existsSync.mockReturnValue(true);
      fs.unlink.mockRejectedValue(new Error('清理失败'));

      // 不应该抛出错误
      await expect(fileService.cleanupTempFiles(mockFiles)).resolves.not.toThrow();
    });
  });
});
