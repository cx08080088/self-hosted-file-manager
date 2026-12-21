/**
 * 路径适配层（Linux / Windows 双平台）
 *
 * 背景：
 *   项目的权限数据（config/users.json、config/roles.json）与前端 API 长期使用
 *   "E:\..." 形式的 Windows 逻辑路径，共涉及 140 个用户、7 个角色、9 类权限。
 *   直接全量改写这些数据风险极高，因此这里保留「逻辑路径」作为数据/API 格式，
 *   只在「真实文件 IO」和「权限比较」两个边界统一转换为「物理路径」。
 *
 *   Linux 上物理根目录默认为已挂载的资料盘 /mnt/usb-archive（可由
 *   FILE_MANAGER_ROOT 覆盖）；Windows 上仍为 E:\，因此同一份代码可在两端运行。
 *
 * 约定：
 *   - 逻辑路径：E:\Public、E:\Users\xxx、E:/Public
 *   - 物理路径：/mnt/usb-archive/Public、/mnt/usb-archive/Users/xxx
 *   - 客户端标识：root/Public、public、legal_archive（由 path-manager 处理，本模块不转换）
 */

const path = require('path');

const LOGICAL_ROOT = '/mnt/usb-archive/';
const DEFAULT_ROOT = process.platform === 'win32' ? LOGICAL_ROOT : '/mnt/usb-archive';
const PHYSICAL_ROOT = path.resolve(process.env.FILE_MANAGER_ROOT || DEFAULT_ROOT);

/** 是否为 E:\ 风格的逻辑路径（兼容 E:/ 与缺失分隔符的 E:Users\...） */
function isLogicalWindows(p) {
  return typeof p === 'string' && /^[A-Za-z]:/.test(p);
}

/** 是否已经是可直接使用的物理路径 */
function isPhysical(p) {
  return typeof p === 'string' && p.startsWith(PHYSICAL_ROOT);
}

/**
 * 逻辑路径 -> 物理路径（真实 IO 前的统一入口）
 * 已经是物理路径的原样返回；客户端标识（root/... 等）原样返回交给 path-manager。
 */
function toPhysical(p) {
  if (typeof p !== 'string' || p.length === 0) return p;
  const s = p.trim();
  if (isPhysical(s)) return path.normalize(s);

  const match = s.match(/^[A-Za-z]:[\\/]?(.*)$/);
  if (match) {
    const rest = match[1].replace(/\\/g, '/');
    return path.normalize(path.join(PHYSICAL_ROOT, rest));
  }

  // 不属于逻辑路径体系：可能是客户端标识或其它绝对路径，交由调用方判断
  return s;
}

/** 物理路径 -> 逻辑路径（写回配置 / 保持既有数据格式时使用） */
function toLogical(p) {
  if (typeof p !== 'string' || !isPhysical(p)) return p;
  const relative = path.relative(PHYSICAL_ROOT, p).replace(/\//g, '\\');
  return relative ? LOGICAL_ROOT + relative : LOGICAL_ROOT;
}

/**
 * 用于权限比较的规范化路径。
 * 注意：Linux 大小写敏感，且路径含中文，因此**不能** toLowerCase()。
 */
function normalizeForCompare(p) {
  return path.normalize(toPhysical(p));
}

/** 安全边界：目标路径必须位于物理根之内 */
function isUnderRoot(p) {
  if (typeof p !== 'string' || p.length === 0) return false;
  const resolved = path.resolve(toPhysical(p));
  return resolved === PHYSICAL_ROOT || resolved.startsWith(PHYSICAL_ROOT + path.sep);
}

/** child 是否等于 parent 或位于其下（正确的路径边界判断，避免 E:\P 匹配 E:\Public） */
function isChildOf(child, parent) {
  const c = path.resolve(toPhysical(child));
  const b = path.resolve(toPhysical(parent));
  return c === b || c.startsWith(b + path.sep);
}

module.exports = {
  LOGICAL_ROOT,
  PHYSICAL_ROOT,
  isLogicalWindows,
  isPhysical,
  toPhysical,
  toLogical,
  normalizeForCompare,
  isUnderRoot,
  isChildOf
};
