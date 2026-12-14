import assert from 'node:assert/strict'
import test from 'node:test'
import {
    getPageDisplaySize,
    mmToPt,
    ptToMm,
    resolvePageSize,
    rotateSize
} from '../src/tools/pdf-assembly/utils/page-sizes.js'
import {
    formatPageRanges,
    parsePageRanges
} from '../src/tools/pdf-assembly/utils/page-ranges.js'

const closeTo = (actual, expected, epsilon = 0.05) => {
    assert.ok(
        Math.abs(actual - expected) <= epsilon,
        `expected ${actual} to be within ${epsilon} of ${expected}`
    )
}

test('mm/pt conversion round trip', () => {
    closeTo(mmToPt(210), 595.28, 0.01)
    closeTo(ptToMm(595.28), 210, 0.01)
})

test('resolvePageSize standard portrait/landscape/auto', () => {
    const portrait = resolvePageSize({pageSize: 'A4', orientation: 'portrait'})
    closeTo(portrait.width, 595.28)
    closeTo(portrait.height, 841.89)

    const landscape = resolvePageSize({pageSize: 'A4', orientation: 'landscape'})
    closeTo(landscape.width, 841.89)
    closeTo(landscape.height, 595.28)

    const auto = resolvePageSize(
        {pageSize: 'A4', orientation: 'auto'},
        {width: 800, height: 500}
    )
    closeTo(auto.width, 841.89)
    closeTo(auto.height, 595.28)
})

test('resolvePageSize custom keeps entered dimensions as-is', () => {
    const size = resolvePageSize({
        pageSize: 'custom',
        orientation: 'portrait',
        customMm: {width: 297, height: 210}
    })
    closeTo(size.width, mmToPt(297))
    closeTo(size.height, mmToPt(210))
})

test('resolvePageSize neighbor uses reference size', () => {
    const size = resolvePageSize({
        pageSize: 'neighbor',
        referenceSize: {width: 600, height: 300}
    })
    assert.deepEqual(size, {width: 600, height: 300})
})

test('resolvePageSize original uses image pixels + DPI + margins', () => {
    const size = resolvePageSize(
        {pageSize: 'original', dpi: 96, marginMm: 0},
        {width: 800, height: 500}
    )
    closeTo(size.width, 600)
    closeTo(size.height, 375)

    const withMargin = resolvePageSize(
        {pageSize: 'original', dpi: 96, marginMm: 10},
        {width: 800, height: 500}
    )
    closeTo(withMargin.width, 600 + mmToPt(10) * 2)
    closeTo(withMargin.height, 375 + mmToPt(10) * 2)
})

test('resolvePageSize rejects invalid custom size', () => {
    assert.throws(
        () => resolvePageSize({pageSize: 'custom', customMm: {width: 6000, height: 200}}),
        /自定义尺寸过大/
    )
})

test('rotateSize swaps width/height for 90/270', () => {
    assert.deepEqual(rotateSize({width: 100, height: 200}, 90), {width: 200, height: 100})
    assert.deepEqual(rotateSize({width: 100, height: 200}, 270), {width: 200, height: 100})
    assert.deepEqual(rotateSize({width: 100, height: 200}, 180), {width: 100, height: 200})
})

test('getPageDisplaySize combines PDF page rotation and item rotation', () => {
    const page = {type: 'pdf', sourceId: 's1', pageIndex: 0, rotation: 90}
    const source = {
        pages: [{width: 841.89, height: 595.28, rotation: 0, rawWidth: 595.28, rawHeight: 841.89}]
    }
    const size = getPageDisplaySize(page, source)
    closeTo(size.width, 841.89)
    closeTo(size.height, 595.28)
})

test('parsePageRanges parses ranges and dedupes', () => {
    assert.deepEqual(parsePageRanges('1-3,5', 10), [0, 1, 2, 4])
    assert.deepEqual(parsePageRanges('3-1', 10), [0, 1, 2])
    assert.deepEqual(parsePageRanges('1-2,2,3', 10), [0, 1, 2])
    assert.deepEqual(parsePageRanges('', 10), [])
})

test('parsePageRanges rejects invalid input', () => {
    assert.throws(() => parsePageRanges('0', 10), /超出范围/)
    assert.throws(() => parsePageRanges('1-11', 10), /超出范围/)
    assert.throws(() => parsePageRanges('abc', 10), /格式不正确/)
})

test('formatPageRanges compresses consecutive pages', () => {
    assert.equal(formatPageRanges([0, 1, 2, 4]), '1-3,5')
    assert.equal(formatPageRanges([]), '')
    assert.equal(formatPageRanges([0]), '1')
})
