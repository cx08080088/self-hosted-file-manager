/**
 * 预览类型分类工具（纯函数，零外部副作用）
 *
 * 用途：
 * - 后端 FileController.previewFile 依据此处返回的 kind/mime 决定如何响应预览请求
 * - 前端 public/js/preview-types.js 为本表的镜像，用于决定是否展示「预览」按钮
 *
 * 设计原则：
 * - 表驱动，扩展名 -> { kind, mime }
 * - 与下载链路解耦：仅描述「该文件以何种方式交给浏览器渲染」
 * - kind 语义：
 *     image   浏览器原生 <img> / inline 渲染
 *     pdf     浏览器内置 PDF 查看器 inline 渲染
 *     text    纯文本/代码，inline + utf-8 渲染
 *     audio   浏览器原生 <audio>，依赖 Range seek
 *     video   浏览器原生 <video>，依赖 Range seek
 *     docx    需 mammoth 转 HTML 后渲染
 *     xlsx    需 SheetJS 转 HTML 后渲染
 *     none    无预览语义，前端不提供预览按钮
 *
 * @author 文件管理系统开发团队
 * @since 2026-11-18
 */

'use strict';

// 扩展名（小写，不含点） -> { kind, mime }
const PREVIEW_MAP = {
  // 图片
  jpg:   { kind: 'image', mime: 'image/jpeg' },
  jpeg:  { kind: 'image', mime: 'image/jpeg' },
  png:   { kind: 'image', mime: 'image/png' },
  gif:   { kind: 'image', mime: 'image/gif' },
  webp:  { kind: 'image', mime: 'image/webp' },
  bmp:   { kind: 'image', mime: 'image/bmp' },
  svg:   { kind: 'image', mime: 'image/svg+xml' },
  ico:   { kind: 'image', mime: 'image/x-icon' },

  // PDF
  pdf:   { kind: 'pdf',   mime: 'application/pdf' },

  // 文本 / 代码（utf-8 渲染）
  txt:   { kind: 'text',  mime: 'text/plain' },
  log:   { kind: 'text',  mime: 'text/plain' },
  md:    { kind: 'text',  mime: 'text/plain' },
  json:  { kind: 'text',  mime: 'text/plain' },
  xml:   { kind: 'text',  mime: 'text/plain' },
  csv:   { kind: 'text',  mime: 'text/plain' },
  tsv:   { kind: 'text',  mime: 'text/plain' },
  yml:   { kind: 'text',  mime: 'text/plain' },
  yaml:  { kind: 'text',  mime: 'text/plain' },
  ini:   { kind: 'text',  mime: 'text/plain' },
  conf:  { kind: 'text',  mime: 'text/plain' },
  env:   { kind: 'text',  mime: 'text/plain' },
  properties: { kind: 'text', mime: 'text/plain' },
  sql:   { kind: 'text',  mime: 'text/plain' },
  js:    { kind: 'text',  mime: 'text/plain' },
  ts:    { kind: 'text',  mime: 'text/plain' },
  css:   { kind: 'text',  mime: 'text/plain' },
  py:    { kind: 'text',  mime: 'text/plain' },
  java:  { kind: 'text',  mime: 'text/plain' },
  cpp:   { kind: 'text',  mime: 'text/plain' },
  c:     { kind: 'text',  mime: 'text/plain' },
  h:     { kind: 'text',  mime: 'text/plain' },
  sh:    { kind: 'text',  mime: 'text/plain' },
  bat:   { kind: 'text',  mime: 'text/plain' },
  html:  { kind: 'text',  mime: 'text/plain' },
  htm:   { kind: 'text',  mime: 'text/plain' },

  // 音频
  mp3:   { kind: 'audio', mime: 'audio/mpeg' },
  wav:   { kind: 'audio', mime: 'audio/wav' },
  ogg:   { kind: 'audio', mime: 'audio/ogg' },
  m4a:   { kind: 'audio', mime: 'audio/mp4' },
  aac:   { kind: 'audio', mime: 'audio/aac' },
  flac:  { kind: 'audio', mime: 'audio/flac' },

  // 视频
  mp4:   { kind: 'video', mime: 'video/mp4' },
  webm:  { kind: 'video', mime: 'video/webm' },
  mov:   { kind: 'video', mime: 'video/quicktime' },

  // Office（需服务端转换引擎）
  docx:  { kind: 'docx',  mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  xlsx:  { kind: 'xlsx',  mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
  xlsm:  { kind: 'xlsx',  mime: 'application/vnd.ms-excel.sheet.macroEnabled.12' }
};

/**
 * 取得文件扩展名（小写，不含点）。无扩展名返回空串。
 * @param {string} filename
 * @returns {string}
 */
function getExtension(filename) {
  if (!filename || typeof filename !== 'string') return '';
  const idx = filename.lastIndexOf('.');
  if (idx < 0 || idx === filename.length - 1) return '';
  return filename.slice(idx + 1).toLowerCase();
}

/**
 * 分类一个文件名的预览类型。
 * @param {string} filename
 * @returns {{kind: string, mime: string, ext: string}} kind==='none' 表示不可预览
 */
function classifyPreview(filename) {
  const ext = getExtension(filename);
  const entry = PREVIEW_MAP[ext];
  if (!entry) {
    return { kind: 'none', mime: 'application/octet-stream', ext };
  }
  return { kind: entry.kind, mime: entry.mime, ext };
}

/**
 * 返回所有「可预览」扩展名数组，供前端镜像表生成 / 校验使用。
 * @returns {string[]}
 */
function listPreviewableExtensions() {
  return Object.keys(PREVIEW_MAP);
}

module.exports = {
  PREVIEW_MAP,
  getExtension,
  classifyPreview,
  listPreviewableExtensions,
};
