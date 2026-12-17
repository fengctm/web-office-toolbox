import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import {createRequire} from 'node:module'
import path from 'node:path'
import test from 'node:test'
import {PDFDocument, PageSizes} from 'pdf-lib'
import {assemblePdf} from '../src/tools/pdf-assembly/utils/assembly-engine.js'
import {
    decryptPdfWithModule,
    isQpdfSuccessCode
} from '../src/tools/pdf-assembly/utils/qpdf-decryptor.js'

const require = createRequire(import.meta.url)

async function loadNodeQpdf() {
    const qpdfDir = path.resolve(process.cwd(), 'node_modules/@jspawn/qpdf-wasm')
    const createQpdf = require(path.join(qpdfDir, 'qpdf.js'))
    const wasmBinary = await fs.readFile(path.join(qpdfDir, 'qpdf.wasm'))

    const qpdf = await createQpdf({
        instantiateWasm(imports, successCallback) {
            WebAssembly.instantiate(wasmBinary, imports).then((result) => {
                successCallback(result.instance)
            })
            return {}
        }
    })

    // Emscripten 在 Node 下非零退出时会写入 process.exitCode，测试中需还原以免污染 node --test 退出码
    const rawCallMain = qpdf.callMain.bind(qpdf)
    qpdf.callMain = (args) => {
        const previousExitCode = process.exitCode
        try {
            return rawCallMain(args)
        } finally {
            process.exitCode = previousExitCode
        }
    }

    return {qpdf}
}

/**
 * 构造一份会在 qpdf 中触发非致命警告（exitCode = 3）的 PDF：
 * 保持字节偏移不变，把 trailer 中的 /Size 调大，使其与最大对象号不一致。
 */
async function makePdfWithWarning() {
    const doc = await PDFDocument.create()
    doc.addPage(PageSizes.A4)
    doc.addPage(PageSizes.A4)
    const rawBytes = await doc.save({useObjectStreams: false})
    const text = Buffer.from(rawBytes).toString('latin1')

    const match = /\/Size\s+(\d+)/.exec(text)
    assert.ok(match, 'expected /Size in generated PDF trailer')

    const originalSize = match[1]
    const bumped = String(Number(originalSize) + 2).padStart(originalSize.length, '0')
    assert.equal(bumped.length, originalSize.length, 'keep byte offsets unchanged')

    const patchedText =
        text.slice(0, match.index) +
        `/Size ${bumped}` +
        text.slice(match.index + match[0].length)

    return Uint8Array.from(Buffer.from(patchedText, 'latin1'))
}

test('isQpdfSuccessCode treats 0 and 3 (warnings) as success', () => {
    assert.equal(isQpdfSuccessCode(0), true)
    assert.equal(isQpdfSuccessCode(3), true)
    assert.equal(isQpdfSuccessCode(1), false)
    assert.equal(isQpdfSuccessCode(2), false)
})

test('decryptPdfWithModule succeeds when qpdf exits with code 3 (warnings) and produces assembleable PDF', async () => {
    const {qpdf} = await loadNodeQpdf()
    const warningPdf = await makePdfWithWarning()

    // 先直接验证该测试夹具确实会触发 qpdf 退出码 3
    qpdf.FS.writeFile('probe-in.pdf', warningPdf)
    let rawExitCode = 0
    try {
        rawExitCode = qpdf.callMain(['--decrypt', 'probe-in.pdf', 'probe-out.pdf'])
    } catch (error) {
        rawExitCode = error?.status ?? 1
    } finally {
        try { qpdf.FS.unlink('probe-in.pdf') } catch {}
        try { qpdf.FS.unlink('probe-out.pdf') } catch {}
    }
    assert.equal(rawExitCode, 3)

    const warnLogs = []
    const originalWarn = console.warn
    console.warn = (...args) => warnLogs.push(args.map(String).join(' '))
    let decryptedBytes
    try {
        decryptedBytes = await decryptPdfWithModule(qpdf, warningPdf, '')
    } finally {
        console.warn = originalWarn
    }
    assert.ok(decryptedBytes.length > 0)
    assert.ok(warnLogs.some((msg) => msg.includes('exitCode=3')))

    const loaded = await PDFDocument.load(decryptedBytes)
    assert.equal(loaded.getPageCount(), 2)

    const assembled = await assemblePdf({
        pages: [
            {id: 'p1', type: 'pdf', sourceId: 'pdf-1', pageIndex: 0, rotation: 0},
            {id: 'p2', type: 'pdf', sourceId: 'pdf-1', pageIndex: 1, rotation: 0}
        ],
        sources: new Map([
            [
                'pdf-1',
                {
                    id: 'pdf-1',
                    type: 'pdf',
                    name: 'warning.pdf',
                    pageCount: 2,
                    file: {
                        name: 'warning.pdf',
                        async arrayBuffer() {
                            return decryptedBytes.buffer.slice(
                                decryptedBytes.byteOffset,
                                decryptedBytes.byteOffset + decryptedBytes.byteLength
                            )
                        }
                    }
                }
            ]
        ])
    })

    const exported = await PDFDocument.load(assembled)
    assert.equal(exported.getPageCount(), 2)
})

test('decryptPdfWithModule rejects and logs console.error on corrupted PDF bytes', async () => {
    const {qpdf} = await loadNodeQpdf()
    const invalidBytes = Uint8Array.from(Buffer.from('not-a-valid-pdf'))

    const errors = []
    const originalError = console.error
    console.error = (...args) => errors.push(args)
    try {
        await assert.rejects(
            () => decryptPdfWithModule(qpdf, invalidBytes, ''),
            /PDF 解密失败，可能需要密码或文件已损坏/
        )
    } finally {
        console.error = originalError
    }

    assert.equal(errors.length, 1)
    assert.match(String(errors[0][0]), /qpdf 解密失败/)
})

test('decryptPdfWithModule rejects when qpdf exits 3 but produces empty output', async () => {
    const files = new Map()
    const fakeQpdf = {
        FS: {
            writeFile(name, data) {
                files.set(name, data)
            },
            readFile(name) {
                return files.get(name) ?? new Uint8Array(0)
            },
            unlink(name) {
                files.delete(name)
            }
        },
        callMain(args) {
            const outName = args[args.length - 1]
            files.set(outName, new Uint8Array(0))
            return 3
        }
    }

    const errors = []
    const originalError = console.error
    console.error = (...args) => errors.push(args)
    try {
        await assert.rejects(
            () => decryptPdfWithModule(fakeQpdf, new Uint8Array([1, 2, 3]), ''),
            /未生成有效文件/
        )
    } finally {
        console.error = originalError
    }

    assert.equal(errors.length, 1)
})
