/**
 * 将勾选的 0-based 页码转换为 assemblePdf 的页面项。
 * 输出按页码升序；重复索引折叠；rotation 固定 0，保留原页面自带旋转。
 * @param {Iterable<number>} selected
 * @param {string} sourceId
 * @returns {Array<{id:string,type:'pdf',sourceId:string,pageIndex:number,rotation:number}>}
 */
export function buildSplitPages(selected, sourceId) {
    return [...new Set(selected)]
        .sort((a, b) => a - b)
        .map((pageIndex) => ({
            id: `split-${pageIndex}`,
            type: 'pdf',
            sourceId,
            pageIndex,
            rotation: 0
        }))
}

/**
 * 把任意两个页码夹到 [0, pageCount-1] 并返回升序闭区间。
 * @param {number} a
 * @param {number} b
 * @param {number} pageCount
 * @returns {[number, number]} 空区间时返回 [0, -1]
 */
export function clampRange(a, b, pageCount) {
    if (!Number.isInteger(pageCount) || pageCount <= 0) return [0, -1]
    const low = Math.min(a, b)
    const high = Math.max(a, b)
    const start = Math.max(0, Math.min(pageCount - 1, low))
    const end = Math.max(0, Math.min(pageCount - 1, high))
    return start <= end ? [start, end] : [0, -1]
}

/**
 * 区间内每一页是否都已选中（空区间返回 false）
 * @param {Set<number>|Iterable<number>} selected
 * @param {number} a
 * @param {number} b
 * @param {number} pageCount
 * @returns {boolean}
 */
export function isRangeSelected(selected, a, b, pageCount) {
    const set = selected instanceof Set ? selected : new Set(selected)
    const [start, end] = clampRange(a, b, pageCount)
    if (start > end) return false
    for (let index = start; index <= end; index += 1) {
        if (!set.has(index)) return false
    }
    return true
}
