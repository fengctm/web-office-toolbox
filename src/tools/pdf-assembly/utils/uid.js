let counter = 0

/**
 * 生成稳定 ID。
 * crypto.randomUUID 只在安全上下文可用，局域网 http 访问时不存在。
 * @param {string} [prefix]
 * @returns {string}
 */
export function uid(prefix = 'id') {
    if (globalThis.crypto?.randomUUID) {
        return `${prefix}-${globalThis.crypto.randomUUID()}`
    }
    counter += 1
    return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}-${Math.random()
        .toString(36)
        .slice(2, 8)}`
}
