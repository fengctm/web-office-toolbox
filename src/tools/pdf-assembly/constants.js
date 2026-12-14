/** PDF 智能组装台常量 */

/** 超过该页数提示用户（不阻止） */
export const MAX_PAGES_WARN = 500
/** 硬上限，避免浏览器内存被打爆 */
export const MAX_PAGES_HARD = 2000
/** 单文件大小提示阈值（MB） */
export const MAX_FILE_MB_WARN = 100
/** 图片最长边上限，超过后等比降采样 */
export const MAX_IMAGE_DIMENSION = 4096
/** 缩略图 CSS 宽度 */
export const THUMBNAIL_WIDTH = 220
/** 同时渲染的缩略图数量 */
export const THUMBNAIL_CONCURRENCY = 2
/** pdf.js 文档缓存数量 */
export const PDF_DOC_CACHE_SIZE = 3

export const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'bmp', 'gif', 'avif']
export const IMAGE_MIME_TYPES = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/bmp',
    'image/gif',
    'image/avif'
]

export const DEFAULT_IMAGE_OPTIONS = Object.freeze({
    pageSize: 'A4',
    orientation: 'auto',
    fit: 'contain',
    marginMm: 0,
    dpi: 96,
    background: 'white',
    customMm: {width: 210, height: 297}
})

export const DEFAULT_BLANK_OPTIONS = Object.freeze({
    pageSize: 'A4',
    orientation: 'portrait',
    marginMm: 0,
    background: 'white',
    customMm: {width: 210, height: 297}
})

export const IMAGE_FIT_OPTIONS = [
    {value: 'contain', title: '等比适应（完整显示）'},
    {value: 'cover', title: '等比填充（裁剪边缘）'},
    {value: 'stretch', title: '拉伸（可能变形）'}
]
