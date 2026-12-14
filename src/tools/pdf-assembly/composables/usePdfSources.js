import {isPasswordError, openPdfDocument} from '@/utils-scripts/pdfjs.js'
import {normalizeImage} from '../utils/image-processor.js'
import {uid} from '../utils/uid.js'

export function isPdfFile(file) {
    if (!file) return false
    return file.type === 'application/pdf' || /\.pdf$/i.test(file.name || '')
}

function normalizeAngle(angle) {
    return ((Math.round(Number(angle) / 90) * 90) % 360 + 360) % 360
}

/**
 * 解析 PDF 文件，读取页数、每页视觉尺寸和元数据
 * @param {File} file
 * @param {{onProgress?: (current:number,total:number)=>void}} [options]
 */
export async function parsePdfSource(file, options = {}) {
    if (!isPdfFile(file)) throw new Error('请选择 PDF 文件')

    let pdf
    try {
        const bytes = new Uint8Array(await file.arrayBuffer())
        pdf = await openPdfDocument({data: bytes})
    } catch (error) {
        if (isPasswordError(error)) {
            const passwordError = new Error('该 PDF 已加密，请输入密码')
            passwordError.code = 'PDF_PASSWORD_REQUIRED'
            throw passwordError
        }
        console.error('[pdf-assembly] PDF 打开失败:', error)
        throw new Error(`PDF 解析失败：${file.name}，文件可能已损坏`)
    }

    try {
        const pageCount = pdf.numPages
        const pages = []

        for (let i = 1; i <= pageCount; i += 1) {
            const page = await pdf.getPage(i)
            const viewport = page.getViewport({scale: 1})
            const rawViewport = page.getViewport({scale: 1, rotation: 0})
            pages.push({
                width: viewport.width,
                height: viewport.height,
                rotation: normalizeAngle(page.rotate),
                rawWidth: rawViewport.width,
                rawHeight: rawViewport.height
            })
            page.cleanup()
            options.onProgress?.(i, pageCount)
        }

        let metadata = {}
        try {
            const info = await pdf.getMetadata()
            metadata = {
                title: info?.info?.Title || '',
                author: info?.info?.Author || '',
                subject: info?.info?.Subject || '',
                keywords: info?.info?.Keywords || ''
            }
        } catch (error) {
            console.warn('[pdf-assembly] 读取 PDF 元数据失败:', error)
        }

        return {
            id: uid('pdf'),
            type: 'pdf',
            file,
            name: file.name,
            size: file.size,
            pageCount,
            pages,
            metadata
        }
    } finally {
        try {
            await pdf.destroy()
        } catch (error) {
            console.warn('[pdf-assembly] 释放 PDF 失败:', error)
        }
    }
}

/**
 * 创建图片资源（完成 EXIF 纠正、格式规范化、降采样）
 * @param {File} file
 */
export async function createImageSource(file) {
    const image = await normalizeImage(file)
    return {
        id: uid('img'),
        type: 'image',
        file,
        name: file.name,
        size: file.size,
        image: {
            ...image,
            url: URL.createObjectURL(image.blob)
        }
    }
}

export function formatBytes(bytes) {
    if (!bytes) return '0 B'
    const units = ['B', 'KB', 'MB', 'GB']
    const index = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)))
    const value = bytes / Math.pow(1024, index)
    return `${parseFloat(value.toFixed(2))} ${units[index]}`
}
