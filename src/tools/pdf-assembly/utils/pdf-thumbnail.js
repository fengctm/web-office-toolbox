function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (blob) resolve(blob)
                else reject(new Error('缩略图编码失败'))
            },
            type,
            quality
        )
    })
}

function createCanvas(width, height) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width))
    canvas.height = Math.max(1, Math.round(height))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('无法创建缩略图画布')
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    return {canvas, ctx}
}

/**
 * 把 PDF 页面渲染为缩略图 Blob
 * @param {import('pdfjs-dist').PDFDocumentProxy} pdfDoc
 * @param {number} pageIndex 从 0 开始
 * @param {number} targetWidth CSS 像素宽度
 * @param {number} rotation 最终旋转角度（应包含页面自身旋转）
 * @returns {Promise<{blob:Blob,width:number,height:number}>}
 */
export async function renderPdfPageThumb(pdfDoc, pageIndex, targetWidth, rotation = 0) {
    const page = await pdfDoc.getPage(pageIndex + 1)
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const base = page.getViewport({scale: 1, rotation})
    if (!base.width || !base.height) {
        page.cleanup()
        throw new Error('PDF 页面尺寸无效')
    }

    const renderWidth = Math.max(1, Math.round(targetWidth * dpr))
    const scale = renderWidth / base.width
    const viewport = page.getViewport({scale, rotation})
    const {canvas, ctx} = createCanvas(viewport.width, viewport.height)

    try {
        await page.render({canvasContext: ctx, viewport}).promise
        const blob = await canvasToBlob(canvas, 'image/jpeg', 0.82)
        return {
            blob,
            width: targetWidth,
            height: (targetWidth * base.height) / base.width
        }
    } finally {
        page.cleanup()
        canvas.width = 0
        canvas.height = 0
    }
}

/**
 * 把 PDF 页面渲染为 dataURL（页码选择器使用）
 * @param {import('pdfjs-dist').PDFDocumentProxy} pdfDoc
 * @param {number} pageIndex
 * @param {number} targetWidth
 * @returns {Promise<{url:string,width:number,height:number}>}
 */
export async function renderPdfPageDataUrl(pdfDoc, pageIndex, targetWidth = 140) {
    const page = await pdfDoc.getPage(pageIndex + 1)
    const base = page.getViewport({scale: 1})
    const scale = targetWidth / base.width
    const viewport = page.getViewport({scale})
    const {canvas, ctx} = createCanvas(viewport.width, viewport.height)

    try {
        await page.render({canvasContext: ctx, viewport}).promise
        return {
            url: canvas.toDataURL('image/jpeg', 0.75),
            width: viewport.width,
            height: viewport.height
        }
    } finally {
        page.cleanup()
        canvas.width = 0
        canvas.height = 0
    }
}
