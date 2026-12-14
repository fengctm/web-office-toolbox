/**
 * 统一的 PDF.js 入口
 *
 * 目标：
 * 1. 使用本地打包的 worker，不依赖 CDN（隐私 + 国内网络 + CSP 友好）
 * 2. 全项目统一关闭 isEvalSupported，缓解 CVE-2024-4367
 * 3. 统一处理加密 PDF 的错误类型
 */
import * as pdfjsLib from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

/** 所有 PDF.js 加载默认关闭 eval */
export const PDFJS_DEFAULT_OPTIONS = Object.freeze({
    isEvalSupported: false
})

/**
 * 创建 PDF.js 加载任务（需要监听进度、取消时使用）
 * @param {object} source - getDocument 的参数，如 {data, password}
 * @param {object} [options] - 额外参数，会覆盖默认值
 * @returns {import('pdfjs-dist').PDFDocumentLoadingTask}
 */
export function createPdfLoadingTask(source = {}, options = {}) {
    return pdfjsLib.getDocument({
        ...PDFJS_DEFAULT_OPTIONS,
        ...source,
        ...options
    })
}

/**
 * 直接打开 PDF 文档
 * @param {object} source
 * @param {object} [options]
 * @returns {Promise<import('pdfjs-dist').PDFDocumentProxy>}
 */
export async function openPdfDocument(source = {}, options = {}) {
    return createPdfLoadingTask(source, options).promise
}

/**
 * 是否为密码/加密相关错误
 * @param {unknown} error
 * @returns {boolean}
 */
export function isPasswordError(error) {
    return !!error && (error.name === 'PasswordException' || error.name === 'EncryptedPDFError')
}

export { pdfjsLib }
