import {
    PDFDocument,
    EncryptedPDFError,
    degrees,
    rgb,
    pushGraphicsState,
    popGraphicsState,
    rectangle,
    clip,
    endPath
} from 'pdf-lib'
import {mmToPt, resolvePageSize, toNumber} from './page-sizes.js'

function createAbortError() {
    return new DOMException('操作已取消', 'AbortError')
}

function checkAbort(signal) {
    if (signal?.aborted) throw createAbortError()
}

function assertRotation(rotation) {
    const value = toNumber(rotation, 0)
    if (!Number.isInteger(value) || value % 90 !== 0) {
        throw new Error('页面旋转角度必须是 90 的整数倍')
    }
    return value
}

function applyRotation(page, rotation) {
    const value = assertRotation(rotation)
    if (value === 0) return

    const current = page.getRotation().angle
    const angle = (((current + value) % 360) + 360) % 360
    page.setRotation(degrees(angle))
}

function drawImageOnPage(page, image, options = {}) {
    const {width, height} = page.getSize()
    const marginMm = Math.max(0, toNumber(options.marginMm, 0))
    const margin = mmToPt(marginMm)
    const availableWidth = width - margin * 2
    const availableHeight = height - margin * 2

    if (!(image.width > 0) || !(image.height > 0)) {
        throw new Error('图片尺寸无效')
    }
    if (availableWidth <= 0 || availableHeight <= 0) {
        throw new Error('页面边距过大')
    }

    const fit = options.fit || 'contain'
    let drawWidth
    let drawHeight

    if (fit === 'stretch') {
        drawWidth = availableWidth
        drawHeight = availableHeight
    } else {
        const scaleX = availableWidth / image.width
        const scaleY = availableHeight / image.height
        const scale = fit === 'cover' ? Math.max(scaleX, scaleY) : Math.min(scaleX, scaleY)
        drawWidth = image.width * scale
        drawHeight = image.height * scale
    }

    if (options.background !== 'transparent') {
        page.drawRectangle({
            x: 0,
            y: 0,
            width,
            height,
            color: rgb(1, 1, 1)
        })
    }

    const draw = () => {
        page.drawImage(image, {
            x: margin + (availableWidth - drawWidth) / 2,
            y: margin + (availableHeight - drawHeight) / 2,
            width: drawWidth,
            height: drawHeight
        })
    }

    if (fit === 'cover') {
        page.pushOperators(
            pushGraphicsState(),
            rectangle(margin, margin, availableWidth, availableHeight),
            clip(),
            endPath()
        )
        try {
            draw()
        } finally {
            page.pushOperators(popGraphicsState())
        }
    } else {
        draw()
    }
}

async function loadSourceDocument(source) {
    try {
        return await PDFDocument.load(await source.file.arrayBuffer(), {
            ignoreEncryption: false,
            updateMetadata: false
        })
    } catch (error) {
        if (error instanceof EncryptedPDFError || /encrypted/i.test(error?.message || '')) {
            throw new Error('暂不支持加密 PDF，请先移除密码后再试')
        }
        console.error('[pdf-assembly] PDF 加载失败:', error)
        throw new Error(`PDF 解析失败：${source.name}`)
    }
}

async function embedSourceImage(pdfDoc, source) {
    const image = source.image
    if (!image?.bytes) throw new Error(`图片资源不存在：${source.name}`)
    if (image.format === 'jpeg') return pdfDoc.embedJpg(image.bytes)
    if (image.format === 'png') return pdfDoc.embedPng(image.bytes)
    throw new Error(`不支持的图片格式：${source.name}`)
}

function copyMetadata(outputDoc, source) {
    const metadata = source?.metadata
    if (!metadata) return

    if (metadata.title) outputDoc.setTitle(metadata.title)
    if (metadata.author) outputDoc.setAuthor(metadata.author)
    if (metadata.subject) outputDoc.setSubject(metadata.subject)
    if (metadata.keywords) {
        const keywords = String(metadata.keywords)
            .split(/[,;，；]/)
            .map((item) => item.trim())
            .filter(Boolean)
        if (keywords.length > 0) outputDoc.setKeywords(keywords)
    }
    outputDoc.setProducer('Web Office Toolbox')
    outputDoc.setCreator('Web Office Toolbox')
}

/**
 * B 模式导出：重建页面
 * @param {object} params
 * @param {Array} params.pages
 * @param {Map} params.sources
 * @param {string|null} [params.mainSourceId]
 * @param {(progress:{phase:string,current:number,total:number,percent:number})=>void} [params.onProgress]
 * @param {AbortSignal} [params.signal]
 * @returns {Promise<Uint8Array>}
 */
export async function assemblePdf({pages, sources, mainSourceId, onProgress, signal}) {
    if (!Array.isArray(pages) || pages.length === 0) {
        throw new Error('没有可导出的页面')
    }

    const report = (phase, current, total, percent) => {
        onProgress?.({phase, current, total, percent})
    }

    checkAbort(signal)
    report('validate', 0, pages.length, 2)

    const outputDoc = await PDFDocument.create()
    const pdfGroups = new Map()
    const copiedPageMap = new Map()

    // 校验 + 按来源分组
    for (const item of pages) {
        checkAbort(signal)
        const rotation = assertRotation(item.rotation)
        item.rotation = rotation

        if (item.type === 'pdf') {
            const source = sources.get(item.sourceId)
            if (!source) throw new Error(`PDF 资源不存在：${item.sourceId}`)
            if (
                !Number.isInteger(item.pageIndex) ||
                item.pageIndex < 0 ||
                item.pageIndex >= source.pageCount
            ) {
                throw new Error(`PDF 页面索引无效：${source.name} 第 ${item.pageIndex + 1} 页`)
            }
            if (!pdfGroups.has(source.id)) pdfGroups.set(source.id, [])
            pdfGroups.get(source.id).push(item)
            continue
        }

        if (item.type === 'image') {
            const source = sources.get(item.sourceId)
            if (!source?.image) throw new Error(`图片资源不存在：${item.sourceId}`)
            continue
        }

        if (item.type === 'blank') continue
        throw new Error(`未知页面类型：${item.type}`)
    }

    // 一次 copyPages 复制同一来源的所有页面，复用字体/图片等资源
    let groupIndex = 0
    for (const [sourceId, items] of pdfGroups) {
        checkAbort(signal)
        const source = sources.get(sourceId)
        const sourceDoc = await loadSourceDocument(source)
        const indices = items.map((item) => item.pageIndex)
        const copiedPages = await outputDoc.copyPages(sourceDoc, indices)

        items.forEach((item, index) => {
            copiedPageMap.set(item.id, copiedPages[index])
        })

        groupIndex += 1
        report('copy', groupIndex, pdfGroups.size, 5 + Math.round((groupIndex / pdfGroups.size) * 30))
    }

    // 按最终顺序组装
    const imageCache = new Map()

    for (let i = 0; i < pages.length; i += 1) {
        checkAbort(signal)
        const item = pages[i]
        let page

        if (item.type === 'pdf') {
            page = copiedPageMap.get(item.id)
            if (!page) throw new Error(`页面复制失败：${item.id}`)
            outputDoc.addPage(page)
        } else if (item.type === 'image') {
            const source = sources.get(item.sourceId)
            if (!source?.image) throw new Error(`图片资源不存在：${item.sourceId}`)

            let image = imageCache.get(source.id)
            if (!image) {
                image = await embedSourceImage(outputDoc, source)
                imageCache.set(source.id, image)
            }

            const size = resolvePageSize(item.options || {}, image)
            page = outputDoc.addPage([size.width, size.height])
            drawImageOnPage(page, image, item.options || {})
        } else if (item.type === 'blank') {
            const size = resolvePageSize(item.options || {}, null)
            page = outputDoc.addPage([size.width, size.height])
        } else {
            throw new Error(`未知页面类型：${item.type}`)
        }

        applyRotation(page, item.rotation)

        report(
            'assemble',
            i + 1,
            pages.length,
            35 + Math.round(((i + 1) / pages.length) * 55)
        )

        if ((i + 1) % 5 === 0) {
            await new Promise((resolve) => setTimeout(resolve, 0))
        }
    }

    checkAbort(signal)
    copyMetadata(outputDoc, sources.get(mainSourceId))

    report('save', 0, 0, 95)
    const bytes = await outputDoc.save({
        useObjectStreams: true,
        addDefaultPage: false
    })

    checkAbort(signal)
    report('done', 0, 0, 100)
    return bytes
}
