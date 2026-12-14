/**
 * PDF Worker Manager
 * 分批读取图片并交给 Worker 处理，避免一次性把全部原图读入内存
 */
const BATCH_SIZE = 10

export class PDFWorkerManager {
    constructor() {
        this.worker = null
        this.isProcessing = false
        this.cancelled = false
        this.cancelNotified = false
        this.awaitingBatch = false
        this.files = []
        this.config = null
        this.processedImages = []
        this.nextIndex = 0
        this.callbacks = {
            onProgress: null,
            onComplete: null,
            onError: null,
            onCancel: null
        }
    }

    init() {
        if (this.worker) {
            this.worker.terminate()
            this.worker = null
        }
        const workerUrl = new URL('/workers/pdf-generator.js', import.meta.url)
        this.worker = new Worker(workerUrl, {type: 'module'})

        this.worker.onmessage = (e) => {
            const {type, data, message, error} = e.data
            switch (type) {
                case 'progress':
                    this.callbacks.onProgress?.(data)
                    break
                case 'batch-complete':
                    this.handleBatchComplete(data)
                    break
                case 'error':
                    this.callbacks.onError?.(message || '未知错误', error)
                    this.cleanup()
                    break
                case 'cancelled':
                    this.notifyCancel()
                    break
            }
        }

        this.worker.onerror = (error) => {
            this.callbacks.onError?.(error?.message || 'Worker 线程错误', error)
            this.cleanup()
        }
    }

    async start(files, config) {
        if (this.isProcessing) throw new Error('任务正在处理中')

        this.isProcessing = true
        this.cancelled = false
        this.cancelNotified = false
        this.awaitingBatch = false
        this.files = files
        this.processedImages = []
        this.nextIndex = 0

        config.compressionQuality = config.compressionQuality ?? 0.92
        // 简化边距逻辑
        const margin = config.pageMargin ?? 0
        config.marginTop = config.marginTop ?? margin
        config.marginRight = config.marginRight ?? margin
        config.marginBottom = config.marginBottom ?? margin
        config.marginLeft = config.marginLeft ?? margin
        this.config = config

        try {
            this.init()
            await this.sendNextBatch()
        } catch (error) {
            this.cleanup()
            throw error
        }
    }

    /**
     * 读取下一批文件并发送给 Worker
     */
    async sendNextBatch() {
        if (this.cancelled) {
            this.notifyCancel()
            return
        }

        if (this.nextIndex >= this.files.length) {
            await this.finish()
            return
        }

        const batch = this.files.slice(this.nextIndex, this.nextIndex + BATCH_SIZE)
        const startIndex = this.nextIndex
        const totalFiles = this.files.length

        try {
            const transferables = []
            const fileData = []

            for (const file of batch) {
                const arrayBuffer = await file.arrayBuffer()
                transferables.push(arrayBuffer)
                fileData.push({
                    name: file.name,
                    type: file.type,
                    size: file.size,
                    arrayBuffer: arrayBuffer
                })
            }

            if (this.cancelled || !this.worker) {
                this.notifyCancel()
                return
            }

            this.awaitingBatch = true
            this.worker.postMessage({
                type: 'process-batch',
                data: {
                    files: fileData,
                    config: this.config,
                    startIndex,
                    totalFiles
                }
            }, transferables)

        } catch (error) {
            if (this.cancelled) {
                this.notifyCancel()
                return
            }
            this.callbacks.onError?.('读取图片失败', error)
            this.cleanup()
        }
    }

    /**
     * 单批处理完成，累积结果并继续下一批
     */
    handleBatchComplete(data) {
        this.awaitingBatch = false

        if (this.cancelled) {
            this.notifyCancel()
            return
        }

        if (!data) {
            this.callbacks.onError?.('Worker 返回数据异常', null)
            this.cleanup()
            return
        }

        if (Array.isArray(data.processedImages) && data.processedImages.length > 0) {
            this.processedImages.push(...data.processedImages)
        }

        this.nextIndex = typeof data.nextIndex === 'number'
            ? data.nextIndex
            : (data.startIndex || 0) + BATCH_SIZE

        this.sendNextBatch()
    }

    /**
     * 所有批次处理完成，生成最终 PDF
     */
    async finish() {
        if (this.cancelled) {
            this.notifyCancel()
            return
        }

        if (this.processedImages.length === 0) {
            this.callbacks.onError?.('所有图片处理失败，无法生成 PDF', null)
            this.cleanup()
            return
        }

        try {
            await this.generateFinalPDF(this.processedImages, this.config)
        } catch (error) {
            this.callbacks.onError?.('PDF生成失败', error)
            this.cleanup()
        }
    }

    async generateFinalPDF(processedImages, config) {
        const {PDFDocument} = await import('pdf-lib')
        const pdfDoc = await PDFDocument.create()

        for (const imgData of processedImages) {
            try {
                const pdfImage = imgData.type === 'image/png'
                    ? await pdfDoc.embedPng(imgData.arrayBuffer)
                    : await pdfDoc.embedJpg(imgData.arrayBuffer)

                const page = pdfDoc.addPage([imgData.pageWidth, imgData.pageHeight])
                page.drawImage(pdfImage, {
                    x: imgData.x, y: imgData.y,
                    width: imgData.drawWidth, height: imgData.drawHeight
                })
            } catch (e) {
                console.error('图片嵌入失败', e)
            }
        }

        const pdfBytes = await pdfDoc.save({useObjectStreams: true, addDefaultPage: false})
        const blob = new Blob([pdfBytes], {type: 'application/pdf'})
        const fileName = config.fileName || `Document_${Date.now()}.pdf`

        if (this.cancelled) {
            this.notifyCancel()
            return
        }

        this.handleDownload(blob, fileName)
    }

    /**
     * 直接打开/下载
     */
    handleDownload(blob, fileName) {
        if (this.cancelled) return

        const url = URL.createObjectURL(blob)
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
            (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

        if (isIOS) {
            // iOS Safari 最佳实践：直接跳转到 Blob URL，浏览器会自动识别为 PDF 预览
            // 这比 window.open 更不容易被拦截
            window.location.href = url
        } else {
            // 桌面端/安卓：静默下载
            const link = document.createElement('a')
            link.href = url
            link.download = fileName
            link.style.display = 'none'
            document.body.appendChild(link)
            link.click()
            document.body.removeChild(link)
        }

        // 延迟释放，确保浏览器已读取数据
        setTimeout(() => URL.revokeObjectURL(url), 5000)
        this.callbacks.onComplete?.()
        this.cleanup()
    }

    cancel() {
        if (!this.isProcessing) {
            this.callbacks.onCancel?.()
            return
        }

        this.cancelled = true

        if (this.awaitingBatch && this.worker) {
            // 有在途批次，等待 Worker 返回 cancelled
            this.worker.postMessage({type: 'cancel'})
        } else {
            // 空闲或正在读取文件，主线程直接取消
            this.notifyCancel()
        }
    }

    notifyCancel() {
        if (this.cancelNotified) return
        this.cancelNotified = true
        this.callbacks.onCancel?.()
        this.cleanup()
    }

    cleanup() {
        this.isProcessing = false
        this.awaitingBatch = false
        this.files = []
        this.config = null
        this.processedImages = []
        this.nextIndex = 0
        if (this.worker) {
            this.worker.terminate()
            this.worker = null
        }
    }

    // 链式调用注册
    onProgress(cb) {
        this.callbacks.onProgress = cb;
        return this
    }

    onComplete(cb) {
        this.callbacks.onComplete = cb;
        return this
    }

    onError(cb) {
        this.callbacks.onError = cb;
        return this
    }

    onCancel(cb) {
        this.callbacks.onCancel = cb;
        return this
    }
}

let managerInstance = null

export function getWorkerManager() {
    if (!managerInstance) managerInstance = new PDFWorkerManager()
    return managerInstance
}
