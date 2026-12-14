import {PageSizes} from 'pdf-lib'

/** 1 mm = 72 / 25.4 pt */
export const mmToPt = (mm) => (Number(mm) * 72) / 25.4
/** 1 pt = 25.4 / 72 mm */
export const ptToMm = (pt) => (Number(pt) * 25.4) / 72
/** 像素按 DPI 转为 pt */
export const pxToPt = (px, dpi = 96) => (Number(px) * 72) / (Number(dpi) || 96)

export function toNumber(value, fallback = 0) {
    if (typeof value === 'number' && Number.isFinite(value)) return value
    const n = Number(value)
    return Number.isFinite(n) ? n : fallback
}

export function roundMm(pt) {
    return Math.round(ptToMm(pt) * 10) / 10
}

const STANDARD_CODES = ['A3', 'A4', 'A5', 'A6', 'Letter', 'Legal', 'Tabloid']

export const STANDARD_PAGE_SIZES = STANDARD_CODES.map((code) => {
    const [width, height] = PageSizes[code]
    return {
        value: code,
        title: `${code}（${roundMm(width)} × ${roundMm(height)} mm）`,
        width,
        height
    }
})

export const PAGE_SIZE_OPTIONS = [
    ...STANDARD_PAGE_SIZES,
    {value: 'original', title: '图片原始尺寸'},
    {value: 'custom', title: '自定义尺寸（mm）'},
    {value: 'neighbor', title: '跟随相邻页尺寸'}
]

export const ORIENTATION_OPTIONS = [
    {value: 'auto', title: '自动（按图片方向）'},
    {value: 'portrait', title: '纵向'},
    {value: 'landscape', title: '横向'}
]

export const DPI_OPTIONS = [
    {value: 72, title: '72 DPI（屏幕）'},
    {value: 96, title: '96 DPI（默认）'},
    {value: 150, title: '150 DPI（打印）'},
    {value: 300, title: '300 DPI（高清打印）'}
]

/**
 * 旋转尺寸（90/270 交换宽高）
 * @param {{width:number,height:number}} size
 * @param {number} degrees
 */
export function rotateSize(size, degrees = 0) {
    const normalized = ((Math.round(toNumber(degrees, 0) / 90) * 90) % 360 + 360) % 360
    if (normalized % 180 === 90) {
        return {width: size.height, height: size.width}
    }
    return {width: size.width, height: size.height}
}

/**
 * 解析最终页面尺寸（单位 pt）
 * @param {object} options
 * @param {{width:number,height:number}|null} [image] 图片像素尺寸
 * @returns {{width:number,height:number}}
 */
export function resolvePageSize(options = {}, image = null) {
    const pageSize = options.pageSize || 'A4'
    const orientation = options.orientation || 'auto'
    const marginMm = Math.max(0, toNumber(options.marginMm, 0))
    const marginPt = mmToPt(marginMm)

    if (pageSize === 'original') {
        if (!image || !(image.width > 0) || !(image.height > 0)) {
            throw new Error('缺少图片尺寸，无法使用原始尺寸')
        }
        const dpi = toNumber(options.dpi, 96)
        if (dpi <= 0) throw new Error('DPI 必须大于 0')
        return {
            width: pxToPt(image.width, dpi) + marginPt * 2,
            height: pxToPt(image.height, dpi) + marginPt * 2
        }
    }

    if (pageSize === 'custom') {
        const custom = options.customMm || {}
        const widthMm = Math.max(1, toNumber(custom.width, 210))
        const heightMm = Math.max(1, toNumber(custom.height, 297))
        if (widthMm > 5000 || heightMm > 5000) {
            throw new Error('自定义尺寸过大（最大 5000 mm）')
        }
        return {width: mmToPt(widthMm), height: mmToPt(heightMm)}
    }

    if (pageSize === 'neighbor') {
        const ref = options.referenceSize
        if (!ref || !(ref.width > 0) || !(ref.height > 0)) {
            throw new Error('缺少参考页面尺寸')
        }
        return {width: ref.width, height: ref.height}
    }

    const base = PageSizes[pageSize]
    if (!base) {
        throw new Error(`不支持的页面尺寸：${pageSize}`)
    }

    let landscape = orientation === 'landscape'
    if (orientation === 'auto') {
        landscape = !!(image && image.width > image.height)
    }

    const [shortSide, longSide] = base
    return landscape
        ? {width: longSide, height: shortSide}
        : {width: shortSide, height: longSide}
}

/**
 * 获取页面在最终文档中的视觉尺寸（含旋转）
 * @param {object} page
 * @param {object|undefined} source
 */
export function getPageDisplaySize(page, source) {
    let size
    if (page.type === 'pdf') {
        const meta = source?.pages?.[page.pageIndex]
        size = {
            width: meta?.rawWidth || meta?.width || PageSizes.A4[0],
            height: meta?.rawHeight || meta?.height || PageSizes.A4[1]
        }
        // rawWidth/rawHeight 是未旋转的页面尺寸，页面自身 /Rotate 和用户旋转都要叠加
        return rotateSize(size, (meta?.rotation || 0) + page.rotation)
    }

    size = page.options?.resolvedSize || {
        width: PageSizes.A4[0],
        height: PageSizes.A4[1]
    }
    return rotateSize(size, page.rotation)
}

/**
 * 插入时使用的参考尺寸：优先锚点页，其次后一页，再次最后一页，最后 A4
 * @param {Array} pages
 * @param {string|null} anchorPageId
 * @param {Map} sources
 */
export function resolveReferenceSize(pages, anchorPageId, sources) {
    const index = pages.findIndex((page) => page.id === anchorPageId)
    const candidates = []

    if (index >= 0) {
        candidates.push(pages[index], pages[index + 1])
    } else if (pages.length > 0) {
        candidates.push(pages[pages.length - 1])
    }

    for (const page of candidates) {
        if (!page) continue
        const size = getPageDisplaySize(page, sources.get(page.sourceId))
        if (size.width > 0 && size.height > 0) return size
    }

    return {width: PageSizes.A4[0], height: PageSizes.A4[1]}
}
