import assert from 'node:assert/strict'
import test from 'node:test'
import {PDFDocument, PageSizes} from 'pdf-lib'
import {assemblePdf} from '../src/tools/pdf-assembly/utils/assembly-engine.js'

const TINY_PNG = Uint8Array.from(
    Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
        'base64'
    )
)

async function makeSourcePdf() {
    const doc = await PDFDocument.create()
    doc.addPage(PageSizes.A4)
    doc.addPage([PageSizes.A4[1], PageSizes.A4[0]])
    doc.addPage(PageSizes.A4)
    doc.setTitle('Engine Test')
    doc.setAuthor('OpenCode')
    return new Uint8Array(await doc.save())
}

function fakeFile(bytes, name) {
    return {
        name,
        async arrayBuffer() {
            return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
        }
    }
}

test('assemblePdf copies pages in order, adds blank/image pages and rotation', async () => {
    const sourceBytes = await makeSourcePdf()
    const source = {
        id: 'pdf-1',
        type: 'pdf',
        name: 'source.pdf',
        file: fakeFile(sourceBytes, 'source.pdf'),
        pageCount: 3,
        pages: [
            {width: 595.28, height: 841.89, rotation: 0, rawWidth: 595.28, rawHeight: 841.89},
            {width: 841.89, height: 595.28, rotation: 0, rawWidth: 841.89, rawHeight: 595.28},
            {width: 595.28, height: 841.89, rotation: 0, rawWidth: 595.28, rawHeight: 841.89}
        ],
        metadata: {title: 'Engine Test', author: 'OpenCode'}
    }

    const imageSource = {
        id: 'img-1',
        type: 'image',
        name: 'dot.png',
        image: {format: 'png', bytes: TINY_PNG, width: 1, height: 1}
    }

    const pages = [
        {id: 'p1', type: 'pdf', sourceId: 'pdf-1', pageIndex: 0, rotation: 90},
        {
            id: 'p2',
            type: 'blank',
            sourceId: null,
            pageIndex: 0,
            rotation: 0,
            options: {pageSize: 'A5', orientation: 'landscape'}
        },
        {
            id: 'p3',
            type: 'image',
            sourceId: 'img-1',
            pageIndex: 0,
            rotation: 0,
            options: {pageSize: 'A4', orientation: 'portrait', fit: 'contain', marginMm: 0}
        },
        {id: 'p4', type: 'pdf', sourceId: 'pdf-1', pageIndex: 2, rotation: 180}
    ]

    const output = await assemblePdf({
        pages,
        sources: new Map([
            ['pdf-1', source],
            ['img-1', imageSource]
        ]),
        mainSourceId: 'pdf-1',
        onProgress: () => {}
    })

    const result = await PDFDocument.load(output)
    assert.equal(result.getPageCount(), 4)
    assert.equal(result.getTitle(), 'Engine Test')
    assert.equal(result.getAuthor(), 'OpenCode')

    const first = result.getPage(0)
    assert.equal(first.getRotation().angle, 90)
    assert.equal(Math.round(first.getWidth()), 595)
    assert.equal(Math.round(first.getHeight()), 842)

    const blank = result.getPage(1)
    assert.equal(Math.round(blank.getWidth()), 595)
    assert.equal(Math.round(blank.getHeight()), 420)

    const last = result.getPage(3)
    assert.equal(last.getRotation().angle, 180)
})

test('assemblePdf validates empty page list and aborted signal', async () => {
    await assert.rejects(
        () => assemblePdf({pages: [], sources: new Map()}),
        /没有可导出的页面/
    )

    const sourceBytes = await makeSourcePdf()
    const source = {
        id: 'pdf-1',
        type: 'pdf',
        name: 'source.pdf',
        file: fakeFile(sourceBytes, 'source.pdf'),
        pageCount: 3,
        pages: []
    }
    const controller = new AbortController()
    controller.abort()

    await assert.rejects(
        () =>
            assemblePdf({
                pages: [{id: 'p1', type: 'pdf', sourceId: 'pdf-1', pageIndex: 0, rotation: 0}],
                sources: new Map([['pdf-1', source]]),
                signal: controller.signal
            }),
        /取消/
    )
})
