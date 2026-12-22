import {computed, ref, shallowRef} from 'vue'
import {isPdfFile, parsePdfSource} from '@/tools/pdf-assembly/composables/usePdfSources.js'
import {usePageThumbnails} from '@/tools/pdf-assembly/composables/usePageThumbnails.js'
import {createDecryptedPdfFile, decryptPdf} from '@/tools/pdf-assembly/utils/qpdf-decryptor.js'
import {assemblePdf} from '@/tools/pdf-assembly/utils/assembly-engine.js'
import {parsePageRanges} from '@/tools/pdf-assembly/utils/page-ranges.js'
import {MAX_PAGES_HARD} from '@/tools/pdf-assembly/constants.js'
import {buildSplitPages, clampRange, isRangeSelected} from '../utils/selection.js'

const PHASE_LABELS = {
    validate: '校验页面',
    copy: '复制页面',
    assemble: '生成页面',
    save: '写入文件',
    done: '完成'
}

export function usePdfSplit() {
    const source = shallowRef(null)
    const selected = ref(new Set())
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

    const pageCount = computed(() => source.value?.pageCount ?? 0)
    const selectedCount = computed(() => selected.value.size)
    const selectedIndices = computed(() => [...selected.value].sort((a, b) => a - b))
    const canExport = computed(
        () =>
            pageCount.value > 0 &&
            selectedCount.value > 0 &&
            !loading.value &&
            !exporting.value
    )

    async function loadPdf(file, password = '') {
        if (!isPdfFile(file)) throw new Error('请选择 PDF 文件')

        resetAll()
        loading.value = true
        loadingText.value = password ? '正在解密 PDF...' : '正在准备 PDF...'

        try {
            const originalBytes = new Uint8Array(await file.arrayBuffer())
            const decryptedBytes = await decryptPdf(originalBytes, password)
            const decryptedFile = createDecryptedPdfFile(decryptedBytes, file.name)

            const parsed = await parsePdfSource(decryptedFile, {
                onProgress: (current, total) => {
                    loadingText.value = `正在读取页面 ${current} / ${total}...`
                }
            })

            if (parsed.pageCount === 0) throw new Error('PDF 不包含任何页面')
            if (parsed.pageCount > MAX_PAGES_HARD) {
                throw new Error(`页面数量超过上限（${MAX_PAGES_HARD} 页）`)
            }

            source.value = parsed
            originalName.value = file.name
            selected.value = new Set()
        } finally {
            loading.value = false
            loadingText.value = ''
        }
    }

    function togglePage(index) {
        if (!Number.isInteger(index) || index < 0 || index >= pageCount.value) return
        const next = new Set(selected.value)
        if (next.has(index)) next.delete(index)
        else next.add(index)
        selected.value = next
    }

    function setPageSelected(index, value) {
        if (!Number.isInteger(index) || index < 0 || index >= pageCount.value) return
        const next = new Set(selected.value)
        if (value) next.add(index)
        else next.delete(index)
        selected.value = next
    }

    function setRangeSelected(from, to, value) {
        const [start, end] = clampRange(from, to, pageCount.value)
        if (start > end) return
        const next = new Set(selected.value)
        for (let index = start; index <= end; index += 1) {
            if (value) next.add(index)
            else next.delete(index)
        }
        selected.value = next
    }

    /** Shift+点击：区间已全选则整段取消，否则整段选中 */
    function toggleRange(from, to) {
        setRangeSelected(from, to, !isRangeSelected(selected.value, from, to, pageCount.value))
    }

    function selectAll() {
        selected.value = new Set(Array.from({length: pageCount.value}, (_, i) => i))
    }

    function clearSelection() {
        selected.value = new Set()
    }

    function invertSelection() {
        const next = new Set()
        for (let index = 0; index < pageCount.value; index += 1) {
            if (!selected.value.has(index)) next.add(index)
        }
        selected.value = next
    }

    function applyRange(text) {
        selected.value = new Set(parsePageRanges(text, pageCount.value))
    }

    async function exportSelected() {
        if (!source.value) throw new Error('请先加载 PDF')

        const pages = buildSplitPages(selected.value, source.value.id)
        if (pages.length === 0) throw new Error('请至少选择 1 页')

        exporting.value = true
        progress.value = 0
        progressPhase.value = PHASE_LABELS.validate
        progressCurrent.value = 0
        progressTotal.value = pages.length
        abortController = new AbortController()

        try {
            return await assemblePdf({
                pages,
                sources: new Map([[source.value.id, source.value]]),
                mainSourceId: source.value.id,
                signal: abortController.signal,
                onProgress: (event) => {
                    progress.value = event.percent
                    progressPhase.value = PHASE_LABELS[event.phase] || event.phase
                    progressCurrent.value = event.current
                    progressTotal.value = event.total || pages.length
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

    function resetAll() {
        cancelExport()
        thumbnails.releaseAll()
        source.value = null
        selected.value = new Set()
        originalName.value = ''
        progress.value = 0
        progressPhase.value = ''
        progressCurrent.value = 0
        progressTotal.value = 0
    }

    function dispose() {
        resetAll()
    }

    return {
        source,
        originalName,
        pageCount,
        selected,
        selectedCount,
        selectedIndices,
        loading,
        loadingText,
        exporting,
        progress,
        progressPhase,
        progressCurrent,
        progressTotal,
        canExport,
        thumbnails,
        loadPdf,
        togglePage,
        setPageSelected,
        setRangeSelected,
        toggleRange,
        selectAll,
        clearSelection,
        invertSelection,
        applyRange,
        exportSelected,
        cancelExport,
        resetAll,
        dispose
    }
}
