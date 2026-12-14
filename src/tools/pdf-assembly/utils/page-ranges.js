/**
 * 页码范围工具
 * 输入从 1 开始，返回从 0 开始的索引数组。
 */

/**
 * @param {string} input 例如 "1-3,5"
 * @param {number} pageCount
 * @returns {number[]} 从 0 开始、升序、去重
 */
export function parsePageRanges(input, pageCount) {
    const text = String(input ?? '').trim()
    if (!text) return []

    const set = new Set()
    const parts = text.split(/[,，]/)

    for (const part of parts) {
        const token = part.trim()
        if (!token) continue

        const match = token.match(/^(\d+)(?:\s*[-~]\s*(\d+))?$/)
        if (!match) {
            throw new Error(`页码格式不正确：${token}`)
        }

        let start = Number(match[1])
        let end = match[2] ? Number(match[2]) : start
        if (start > end) [start, end] = [end, start]

        if (start < 1 || end > pageCount) {
            throw new Error(`页码超出范围（1-${pageCount}）：${token}`)
        }

        for (let i = start; i <= end; i += 1) {
            set.add(i - 1)
        }
    }

    return [...set].sort((a, b) => a - b)
}

/**
 * 将索引数组格式化为 "1-3,5"
 * @param {number[]} indices 从 0 开始
 * @returns {string}
 */
export function formatPageRanges(indices = []) {
    const sorted = [...new Set(indices)].sort((a, b) => a - b)
    if (sorted.length === 0) return ''

    const parts = []
    let start = sorted[0]
    let prev = sorted[0]

    for (let i = 1; i < sorted.length; i += 1) {
        const current = sorted[i]
        if (current === prev + 1) {
            prev = current
            continue
        }
        parts.push(start === prev ? `${start + 1}` : `${start + 1}-${prev + 1}`)
        start = current
        prev = current
    }
    parts.push(start === prev ? `${start + 1}` : `${start + 1}-${prev + 1}`)

    return parts.join(',')
}
