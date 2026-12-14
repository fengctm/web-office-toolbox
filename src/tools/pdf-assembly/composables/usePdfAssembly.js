import {computed, ref, shallowRef} from 'vue'
import {
    createImageSource,
    formatBytes,
    isPdfFile,
    parsePdfSource
} from './usePdfSources.js'
import {
    DEFAULT_BLANK_OPTIONS,
    DEFAULT_IMAGE_OPTIONS,
    MAX_PAGES_HARD
} from '../constants.js'
import {
    mmToPt,
    resolvePageSize,
    resolveReferenceSize
} from '../utils/page-sizes.js'
import {assemblePdf} from '../utils/assembly-engine.js'
import {createDecryptedPdfFile, decryptPdf} from '../utils/qpdf-decryptor.js'
import {uid} from '../utils/uid.js'
import {usePageThumbnails} from './usePageThumbnails.js'

const PHASE_LABELS = {
    validate: '校验页面',
    copy: '复制 PDF 页面',
    assemble: '生成页面',
    save: '写入文件',
    done: '完成'
}

export function usePdfAssembly() {
    const pages = ref([])
    const sources = shallowRef(new Map())
    const mainSourceId = ref(null)
    const originalName = ref('')

    const loading = ref(false)
    const loadingText = ref('')
    const exporting = ref(false)
    const progress = ref(0)
    const progressPhase = ref('')
    const progressCurrent = ref(0)
    const progressTotal = ref(0)

    const thumbnails = usePageThumbnails()
    let abortController = null

    const pageCount = computed(() => pages.value.length)
    const canExport = computed(
        () => pages.value.length > 0 && !loading.value && !exporting.value
    )

    function getSource(sourceId) {
        return sources.value.get(sourceId)
    }

    function registerSources(list) {
        const next = new Map(sources.value)
        for (const source of list) next.set(source.id, source)
        sources.value = next
    }

    function createPdfPage(source, pageIndex) {
        return {
            id: uid('page'),
            type: 'pdf',
            sourceId: source.id,
            pageIndex,
            rotation: 0
        }
    }

    function createImagePage(source, options) {
        const resolvedSize = resolvePageSize(options, source.image)
        const marginPt = mmToPt(Math.max(0, Number(options.marginMm) || 0))
        if (marginPt * 2 >= Math.min(resolvedSize.width, resolvedSize.height)) {
            throw new Error('页面边距过大，请减小边距或增大页面尺寸')
        }
        return {
            id: uid('page'),
            type: 'image',
            sourceId: source.id,
            pageIndex: 0,
            rotation: 0,
            options: {...options, resolvedSize}
        }
    }

    function createBlankPage(options) {
        const resolvedSize = resolvePageSize(options, null)
        return {
            id: uid('page'),
            type: 'blank',
            sourceId: null,
            pageIndex: 0,
            rotation: 0,
            options: {...options, resolvedSize}
        }
    }

    function getReferenceSize(anchorPageId) {
        return resolveReferenceSize(pages.value, anchorPageId, sources.value)
    }

    function releaseImageSource(source) {
        if (source?.type === 'image' && source.image?.url) {
            URL.revokeObjectURL(source.image.url)
        }
    }

    async function loadMainPdf(file, password = '') {
        if (!isPdfFile(file)) throw new Error('请选择 PDF 文件')

        loading.value = true
        loadingText.value = password ? '正在解密 PDF...' : '正在准备 PDF...'

        try {
            const originalBytes = new Uint8Array(await file.arrayBuffer())
            const decryptedBytes = await decryptPdf(originalBytes, password)
            const decryptedFile = createDecryptedPdfFile(decryptedBytes, file.name)

            loadingText.value = '正在解析 PDF...'
            const source = await parsePdfSource(decryptedFile, {
                onProgress: (current, total) => {
                    loadingText.value = `正在读取页面 ${current} / ${total}...`
                }
            })

            if (source.pageCount === 0) throw new Error('PDF 不包含任何页面')
            if (source.pageCount > MAX_PAGES_HARD) {
                throw new Error(`页面数量超过上限（${MAX_PAGES_HARD} 页）`)
            }

            thumbnails.releaseAll()
            for (const old of sources.value.values()) releaseImageSource(old)

            sources.value = new Map([[source.id, source]])
            mainSourceId.value = source.id
            originalName.value = file.name
            pages.value = source.pages.map((_, pageIndex) =>
                createPdfPage(source, pageIndex)
            )
        } finally {
            loading.value = false
            loadingText.value = ''
        }
    }

    /**
     * 批量插入内容（PDF / 图片 / 空白页）
     * @param {{items:Array}} payload
     * @param {string|null} anchorPageId
     * @returns {Promise<number>}
     */
    async function insertContents(payload, anchorPageId) {
        const items = payload?.items || []
        if (items.length === 0) throw new Error('请先选择要插入的内容')

        // 先完成图片规范化，失败则整体不提交
        const preparedImages = new Map()
        try {
            for (let i = 0; i < items.length; i += 1) {
                const item = items[i]
                if (item.kind === 'image') {
                    preparedImages.set(i, await createImageSource(item.file))
                }
            }
        } catch (error) {
            for (const source of preparedImages.values()) {
                URL.revokeObjectURL(source.image.url)
            }
            throw error
        }

        const newPages = []
        const usedSources = []

        try {
            for (let i = 0; i < items.length; i += 1) {
                const item = items[i]

                if (item.kind === 'pdf') {
                    const source = item.source
                    usedSources.push(source)
                    const indices = [...new Set(item.selectedIndices || [])].sort(
                        (a, b) => a - b
                    )
                    if (indices.length === 0) {
                        throw new Error(`请选择 ${source.name} 要插入的页码`)
                    }
                    for (const index of indices) {
                        if (
                            !Number.isInteger(index) ||
                            index < 0 ||
                            index >= source.pageCount
                        ) {
                            throw new Error(`页码无效：${source.name} 第 ${index + 1} 页`)
                        }
                        newPages.push(createPdfPage(source, index))
                    }
                } else if (item.kind === 'image') {
                    const source = preparedImages.get(i)
                    usedSources.push(source)
                    const options = {...DEFAULT_IMAGE_OPTIONS, ...(item.options || {})}
                    newPages.push(createImagePage(source, options))
                } else if (item.kind === 'blank') {
                    const count = Math.max(1, Math.min(20, Number(item.count) || 1))
                    const options = {...DEFAULT_BLANK_OPTIONS, ...(item.options || {})}
                    for (let c = 0; c < count; c += 1) {
                        newPages.push(createBlankPage(options))
                    }
                } else {
                    throw new Error('未知的插入内容')
                }
            }

            if (pages.value.length + newPages.length > MAX_PAGES_HARD) {
                throw new Error(`页面数量超过上限（${MAX_PAGES_HARD} 页）`)
            }

            if (newPages.length === 0) throw new Error('没有生成任何页面')
        } catch (error) {
            for (const source of preparedImages.values()) {
                URL.revokeObjectURL(source.image.url)
            }
            throw error
        }

        registerSources(usedSources)

        const anchorIndex = anchorPageId
            ? pages.value.findIndex((page) => page.id === anchorPageId)
            : -1
        const insertIndex = anchorIndex >= 0 ? anchorIndex + 1 : pages.value.length
        pages.value.splice(insertIndex, 0, ...newPages)

        return newPages.length
    }

    function removePage(pageId) {
        const index = pages.value.findIndex((page) => page.id === pageId)
        if (index < 0) return

        const [removed] = pages.value.splice(index, 1)
        if (!removed.sourceId) return
        if (pages.value.some((page) => page.sourceId === removed.sourceId)) return

        const source = sources.value.get(removed.sourceId)
        thumbnails.releaseSource(removed.sourceId)
        releaseImageSource(source)

        const next = new Map(sources.value)
        next.delete(removed.sourceId)
        sources.value = next

        if (mainSourceId.value === removed.sourceId) {
            mainSourceId.value = null
        }
    }

    function duplicatePage(pageId) {
        const index = pages.value.findIndex((page) => page.id === pageId)
        if (index < 0) return

        const page = pages.value[index]
        const copy = {
            ...page,
            id: uid('page'),
            options: page.options
                ? JSON.parse(JSON.stringify(page.options))
                : undefined
        }
        pages.value.splice(index + 1, 0, copy)
    }

    function rotatePage(pageId) {
        const page = pages.value.find((item) => item.id === pageId)
        if (!page) return
        page.rotation = (Number(page.rotation || 0) + 90) % 360
    }

    function movePage(pageId, delta) {
        const index = pages.value.findIndex((page) => page.id === pageId)
        if (index < 0) return
        const target = index + delta
        if (target < 0 || target >= pages.value.length) return
        const [page] = pages.value.splice(index, 1)
        pages.value.splice(target, 0, page)
    }

    function reorder(nextPages) {
        if (!Array.isArray(nextPages)) return
        pages.value = nextPages
    }

    function clearAll() {
        thumbnails.releaseAll()
        for (const source of sources.value.values()) releaseImageSource(source)
        pages.value = []
        sources.value = new Map()
        mainSourceId.value = null
        originalName.value = ''
        progress.value = 0
        progressPhase.value = ''
        progressCurrent.value = 0
        progressTotal.value = 0
    }

    async function exportPdf() {
        if (pages.value.length === 0) throw new Error('没有可导出的页面')
        if (pages.value.length > MAX_PAGES_HARD) {
            throw new Error(`页面数量超过上限（${MAX_PAGES_HARD} 页）`)
        }

        exporting.value = true
        progress.value = 0
        progressPhase.value = PHASE_LABELS.validate
        progressCurrent.value = 0
        progressTotal.value = pages.value.length
        abortController = new AbortController()

        try {
            const snapshot = pages.value.map((page) => ({
                ...page,
                options: page.options
                    ? JSON.parse(JSON.stringify(page.options))
                    : undefined
            }))

            return await assemblePdf({
                pages: snapshot,
                sources: new Map(sources.value),
                mainSourceId: mainSourceId.value,
                signal: abortController.signal,
                onProgress: (event) => {
                    progress.value = event.percent
                    progressPhase.value = PHASE_LABELS[event.phase] || event.phase
                    progressCurrent.value = event.current
                    progressTotal.value = event.total || snapshot.length
                }
            })
        } finally {
            exporting.value = false
            abortController = null
        }
    }

    function cancelExport() {
        abortController?.abort()
    }

    function dispose() {
        clearAll()
    }

    return {
        pages,
        sources,
        mainSourceId,
        originalName,
        loading,
        loadingText,
        exporting,
        progress,
        progressPhase,
        progressCurrent,
        progressTotal,
        pageCount,
        canExport,
        thumbnails,

        getSource,
        getReferenceSize,
        loadMainPdf,
        insertContents,
        removePage,
        duplicatePage,
        rotatePage,
        movePage,
        reorder,
        clearAll,
        exportPdf,
        cancelExport,
        dispose,
        formatBytes
    }
}
