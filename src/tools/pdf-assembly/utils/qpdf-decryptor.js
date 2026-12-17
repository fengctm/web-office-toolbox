/**
 * qpdf-wasm 解密封装
 *
 * pdf.js 的“解锁”只发生在读取侧，不能把解密后的 PDF 再序列化出来；
 * pdf-lib 也不支持解密。因此加密 PDF 在进入组装引擎前，统一用 qpdf 解密。
 *
 * 使用单线程构建 @jspawn/qpdf-wasm，避免 SharedArrayBuffer / COOP-COEP 限制。
 */

let modulePromise = null
let queue = Promise.resolve()

function loadScript(url) {
    return new Promise((resolve, reject) => {
        const selector = 'script[data-qpdf-loader]'
        const existing = document.querySelector(selector)
        if (existing) {
            if (existing.dataset.loaded === '1') resolve()
            else {
                existing.addEventListener('load', () => resolve(), {once: true})
                existing.addEventListener(
                    'error',
                    () => reject(new Error('qpdf 脚本加载失败')),
                    {once: true}
                )
            }
            return
        }

        const script = document.createElement('script')
        script.src = url
        script.async = true
        script.dataset.qpdfLoader = '1'
        script.onload = () => {
            script.dataset.loaded = '1'
            resolve()
        }
        script.onerror = () => {
            script.remove()
            reject(new Error('qpdf 脚本加载失败'))
        }
        document.head.appendChild(script)
    })
}

async function createQpdfModule() {
    // qpdf.js 是 Emscripten 生成的 classic script，依赖全局 exports/Module。
    // 用 ?url 按原样加载，避免 Rollup 改写其初始化顺序。
    const [scriptModule, wasmModule] = await Promise.all([
        import('@jspawn/qpdf-wasm/qpdf.js?url'),
        import('@jspawn/qpdf-wasm/qpdf.wasm?url')
    ])

    const scriptUrl = scriptModule.default
    const wasmUrl = wasmModule.default
    const previousExports = globalThis.exports

    globalThis.exports = {}
    try {
        await loadScript(scriptUrl)
        const factory = globalThis.exports?.Module || globalThis.Module
        if (typeof factory !== 'function') {
            throw new Error('qpdf 初始化失败')
        }
        return await factory({locateFile: () => wasmUrl})
    } finally {
        if (previousExports === undefined) delete globalThis.exports
        else globalThis.exports = previousExports
    }
}

async function loadQpdf() {
    if (!modulePromise) {
        modulePromise = createQpdfModule().catch((error) => {
            modulePromise = null
            console.error('[pdf-assembly] qpdf-wasm 加载失败:', error)
            throw new Error('PDF 解密引擎加载失败，请刷新页面后重试')
        })
    }
    return modulePromise
}

export function isQpdfSuccessCode(code) {
    return code === 0 || code === 3
}

/**
 * 使用已初始化的 qpdf-wasm 实例执行解密（可被单元测试直接复用）
 * @param {object} qpdf
 * @param {Uint8Array|ArrayBuffer} bytes
 * @param {string} [password]
 * @returns {Promise<Uint8Array>}
 */
export async function decryptPdfWithModule(qpdf, bytes, password = '') {
    const input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
    const nonce = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    const inputName = `in-${nonce}.pdf`
    const outputName = `out-${nonce}.pdf`

    qpdf.FS.writeFile(inputName, input)

    try {
        const args = ['--decrypt']
        if (password) args.push(`--password=${password}`)
        args.push(inputName, outputName)

        let code = 0
        try {
            code = qpdf.callMain(args)
        } catch (error) {
            code = error?.status ?? 1
        }

        if (!isQpdfSuccessCode(code)) {
            console.error('[pdf-assembly] qpdf 解密失败:', {
                exitCode: code,
                hasPassword: Boolean(password),
                inputBytes: input.byteLength
            })
            throw new Error(
                password
                    ? 'PDF 密码错误，或文件已损坏'
                    : 'PDF 解密失败，可能需要密码或文件已损坏'
            )
        }

        if (code === 3) {
            console.warn('[pdf-assembly] qpdf 解密完成但存在非致命警告 (exitCode=3)')
        }

        let output
        try {
            output = qpdf.FS.readFile(outputName)
        } catch (error) {
            console.error('[pdf-assembly] 读取 qpdf 输出文件失败:', {
                exitCode: code,
                error
            })
            throw new Error('PDF 处理失败，未生成有效文件')
        }

        if (!output || output.length === 0) {
            console.error('[pdf-assembly] qpdf 生成了空文件:', {exitCode: code})
            throw new Error('PDF 处理失败，未生成有效文件')
        }

        // 复制一份，避免后续调用复用 wasm 内存
        return new Uint8Array(output)
    } finally {
        try {
            qpdf.FS.unlink(inputName)
        } catch (error) {
            // ignore
        }
        try {
            qpdf.FS.unlink(outputName)
        } catch (error) {
            // ignore
        }
    }
}

async function runDecrypt(bytes, password) {
    const qpdf = await loadQpdf()
    return decryptPdfWithModule(qpdf, bytes, password)
}

/**
 * 解密 PDF（qpdf --decrypt）。
 * 对未加密 PDF 等价于一次复制，但会确保输出不含 /Encrypt。
 * @param {Uint8Array} bytes
 * @param {string} [password]
 * @returns {Promise<Uint8Array>}
 */
export function decryptPdf(bytes, password = '') {
    const input = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
    const run = queue.then(() => runDecrypt(input, password || ''))
    queue = run.catch(() => {})
    return run
}

/**
 * 把解密后的字节包装成 File，供 parsePdfSource / pdf-lib 使用
 * @param {Uint8Array} bytes
 * @param {string} name
 * @returns {File}
 */
export function createDecryptedPdfFile(bytes, name = 'document.pdf') {
    return new File([bytes], name, {type: 'application/pdf'})
}
