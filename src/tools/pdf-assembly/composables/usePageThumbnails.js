import {PDF_DOC_CACHE_SIZE, THUMBNAIL_CONCURRENCY} from '../constants.js'
import {openPdfDocument} from '@/utils-scripts/pdfjs.js'
import {renderPdfPageThumb} from '../utils/pdf-thumbnail.js'

/**
 * PDF 缩略图缓存 + pdf.js 文档缓存
 */
export function usePageThumbnails() {
    const cache = new Map() // key -> {url,width,height}
    const inflight = new Map() // key -> Promise
    const docs = new Map() // sourceId -> {promise,doc,active,lastUsed}
    const queue = []
    let activeTasks = 0
    let generation = 0

    function destroyDoc(doc) {
        if (!doc?.destroy) return
        Promise.resolve(doc.destroy()).catch((error) => {
            console.warn('[pdf-assembly] 释放 PDF 文档失败:', error)
        })
    }

    function evictDocs() {
        while (docs.size > PDF_DOC_CACHE_SIZE) {
            let candidate = null
            for (const [id, entry] of docs) {
                if (entry.active > 0) continue
                if (!candidate || entry.lastUsed < candidate.entry.lastUsed) {
                    candidate = {id, entry}
                }
            }
            if (!candidate) return
            destroyDoc(candidate.entry.doc)
            docs.delete(candidate.id)
        }
    }

    function getDocEntry(source) {
        const existing = docs.get(source.id)
        if (existing) {
            existing.lastUsed = Date.now()
            return existing
        }

        const entry = {
            promise: null,
            doc: null,
            active: 0,
            lastUsed: Date.now()
        }

        entry.promise = (async () => {
            const bytes = new Uint8Array(await source.file.arrayBuffer())
            const doc = await openPdfDocument({data: bytes})
            entry.doc = doc
            return doc
        })()

        entry.promise.catch(() => {
            docs.delete(source.id)
        })

        docs.set(source.id, entry)
        evictDocs()
        return entry
    }

    async function runRenderTask(source, pageIndex, width, rotation) {
        const entry = getDocEntry(source)
        await entry.promise
        entry.active += 1
        try {
            return await renderPdfPageThumb(entry.doc, pageIndex, width, rotation)
        } finally {
            entry.active -= 1
            entry.lastUsed = Date.now()
            evictDocs()
        }
    }

    function pump() {
        while (activeTasks < THUMBNAIL_CONCURRENCY && queue.length > 0) {
            const task = queue.shift()
            activeTasks += 1
            Promise.resolve()
                .then(task.run)
                .then(task.resolve, task.reject)
                .finally(() => {
                    activeTasks -= 1
                    pump()
                })
        }
    }

    /**
     * @param {object} source
     * @param {number} pageIndex
     * @param {number} width
     * @param {number} rotation
     * @returns {Promise<{url:string,width:number,height:number}|null>}
     */
    function getThumbnail(source, pageIndex, width, rotation) {
        const key = `${source.id}:${pageIndex}:${width}:${rotation}`
        const cached = cache.get(key)
        if (cached) return Promise.resolve(cached)

        const running = inflight.get(key)
        if (running) return running

        const taskGeneration = generation
        let resolveTask
        let rejectTask
        const promise = new Promise((resolve, reject) => {
            resolveTask = resolve
            rejectTask = reject
        })

        inflight.set(key, promise)
        promise.then(
            () => inflight.delete(key),
            () => inflight.delete(key)
        )

        queue.push({
            resolve: (result) => {
                if (!result) {
                    resolveTask(null)
                    return
                }
                if (taskGeneration !== generation) {
                    URL.revokeObjectURL(result.url)
                    resolveTask(null)
                    return
                }
                const value = {url: result.url, width: result.width, height: result.height}
                cache.set(key, value)
                resolveTask(value)
            },
            reject: (error) => {
                console.warn('[pdf-assembly] 缩略图渲染失败:', error)
                resolveTask(null)
            },
            run: async () => {
                const result = await runRenderTask(source, pageIndex, width, rotation)
                const url = URL.createObjectURL(result.blob)
                return {url, width: result.width, height: result.height}
            }
        })
        pump()

        return promise
    }

    function releaseSource(sourceId) {
        const prefix = `${sourceId}:`
        for (const [key, value] of cache) {
            if (key.startsWith(prefix)) {
                URL.revokeObjectURL(value.url)
                cache.delete(key)
            }
        }
        const entry = docs.get(sourceId)
        if (entry) {
            destroyDoc(entry.doc)
            docs.delete(sourceId)
        }
    }

    function releaseAll() {
        generation += 1
        for (const value of cache.values()) {
            URL.revokeObjectURL(value.url)
        }
        cache.clear()
        for (const entry of docs.values()) {
            destroyDoc(entry.doc)
        }
        docs.clear()
    }

    return {
        getThumbnail,
        releaseSource,
        releaseAll
    }
}
