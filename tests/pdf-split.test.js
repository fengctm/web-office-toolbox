import assert from 'node:assert/strict'
import test from 'node:test'
import {PDFDocument} from 'pdf-lib'
import {assemblePdf} from '../src/tools/pdf-assembly/utils/assembly-engine.js'
import {buildSplitPages, clampRange, isRangeSelected} from '../src/tools/pdf-split/utils/selection.js'

async function makeSourcePdf() {
    const doc = await PDFDocument.create()
    for (let i = 0; i < 10; i += 1) {
        doc.addPage([400 + i * 10, 600])
    }
    doc.setTitle('Split Test')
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

async function makeSource() {
    const bytes = await makeSourcePdf()
    return {
        id: 'pdf-1',
        type: 'pdf',
        name: 'source.pdf',
        file: fakeFile(bytes, 'source.pdf'),
        pageCount: 10,
        pages: Array.from({length: 10}, (_, i) => ({
            width: 400 + i * 10,
            height: 600,
            rotation: 0,
            rawWidth: 400 + i * 10,
            rawHeight: 600
        })),
        metadata: {title: 'Split Test'}
    }
}

test('buildSplitPages sorts, dedupes and maps selections to pdf page items', () => {
    assert.deepEqual(buildSplitPages(new Set(), 'pdf-1'), [])

    const pages = buildSplitPages([4, 0, 4, 2], 'pdf-1')

    assert.deepEqual(
        pages.map((page) => page.pageIndex),
        [0, 2, 4]
    )
    assert.deepEqual(
        pages.map((page) => page.id),
        ['split-0', 'split-2', 'split-4']
    )
    for (const page of pages) {
        assert.equal(page.type, 'pdf')
        assert.equal(page.sourceId, 'pdf-1')
        assert.equal(page.rotation, 0)
    }
})

test('clampRange and isRangeSelected clamp ranges and detect full coverage', () => {
    assert.deepEqual(clampRange(4, 1, 10), [1, 4])
    assert.deepEqual(clampRange(-3, 2, 5), [0, 2])
    assert.deepEqual(clampRange(9, 20, 10), [9, 9])
    assert.deepEqual(clampRange(0, 0, 0), [0, -1])

    assert.equal(isRangeSelected(new Set([1, 2, 3]), 1, 3, 10), true)
    assert.equal(isRangeSelected(new Set([1, 3]), 1, 3, 10), false)
    assert.equal(isRangeSelected(new Set([0]), 0, 0, 0), false)
})

test('assemblePdf exports only the selected pages in ascending order', async () => {
    const source = await makeSource()
    const pages = buildSplitPages(new Set([8, 0, 4, 2, 6]), 'pdf-1')

    const output = await assemblePdf({
        pages,
        sources: new Map([['pdf-1', source]]),
        mainSourceId: 'pdf-1'
    })

    const result = await PDFDocument.load(output)
    assert.equal(result.getPageCount(), 5)
    assert.deepEqual(
        result.getPages().map((page) => Math.round(page.getWidth())),
        [400, 420, 440, 460, 480]
    )
    assert.equal(result.getTitle(), 'Split Test')
})
