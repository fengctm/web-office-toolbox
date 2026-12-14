import {IMAGE_EXTENSIONS, IMAGE_MIME_TYPES, MAX_IMAGE_DIMENSION} from '../constants.js'

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10]

const EXT_MIME = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    bmp: 'image/bmp',
    gif: 'image/gif',
    avif: 'image/avif'
}

export function getFileExtension(name = '') {
    const index = name.lastIndexOf('.')
    return index >= 0 ? name.slice(index + 1).toLowerCase() : ''
}

export function isImageFile(file) {
    if (!file) return false
    if (IMAGE_MIME_TYPES.includes(file.type)) return true
    return IMAGE_EXTENSIONS.includes(getFileExtension(file.name))
}

export function sniffImageType(bytes) {
    if (!bytes || bytes.length < 12) return null

    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg'
    if (PNG_SIGNATURE.every((value, index) => bytes[index] === value)) return 'png'
    if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return 'gif'
    if (bytes[0] === 0x42 && bytes[1] === 0x4d) return 'bmp'
    if (
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
    ) {
        return 'webp'
    }
    if (bytes[4] === 0x66 && bytes[5] === 0x74 && bytes[6] === 0x79 && bytes[7] === 0x70) {
        const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11])
        if (brand === 'avif' || brand === 'avis') return 'avif'
    }
    return null
}

function readUint16(view, offset, littleEndian) {
    return view.getUint16(offset, littleEndian)
}

function readUint32(view, offset, littleEndian) {
    return view.getUint32(offset, littleEndian)
}

/**
 * 读取 JPEG EXIF Orientation，失败时返回 1
 * @param {Uint8Array} bytes
 * @returns {number}
 */
export function getJpegOrientation(bytes) {
    try {
        const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
        if (view.getUint16(0) !== 0xffd8) return 1

        let offset = 2
        while (offset + 4 < view.byteLength) {
            if (view.getUint8(offset) !== 0xff) {
                offset += 1
                continue
            }
            const marker = view.getUint8(offset + 1)
            offset += 2

            if (marker === 0xd8 || marker === 0xd9) continue
            if (marker === 0xda) break // SOS

            const length = view.getUint16(offset)
            if (length < 2) break

            if (marker === 0xe1) {
                const exifStart = offset + 2
                if (
                    exifStart + 6 <= view.byteLength &&
                    bytes[exifStart] === 0x45 &&
                    bytes[exifStart + 1] === 0x78 &&
                    bytes[exifStart + 2] === 0x69 &&
                    bytes[exifStart + 3] === 0x66
                ) {
                    const tiffStart = exifStart + 6
                    if (tiffStart + 8 > view.byteLength) return 1

                    const byteOrder = String.fromCharCode(
                        bytes[tiffStart],
                        bytes[tiffStart + 1]
                    )
                    const littleEndian = byteOrder === 'II'
                    if (!littleEndian && byteOrder !== 'MM') return 1

                    if (readUint16(view, tiffStart + 2, littleEndian) !== 42) return 1
                    const ifdOffset = readUint32(view, tiffStart + 4, littleEndian)
                    const ifdStart = tiffStart + ifdOffset
                    if (ifdStart + 2 > view.byteLength) return 1

                    const entryCount = readUint16(view, ifdStart, littleEndian)
                    for (let i = 0; i < entryCount; i += 1) {
                        const entry = ifdStart + 2 + i * 12
                        if (entry + 12 > view.byteLength) break
                        const tag = readUint16(view, entry, littleEndian)
                        if (tag !== 0x0112) continue
                        const type = readUint16(view, entry + 2, littleEndian)
                        const count = readUint32(view, entry + 4, littleEndian)
                        if (type === 3 && count === 1) {
                            const value = readUint16(view, entry + 8, littleEndian)
                            return value >= 1 && value <= 8 ? value : 1
                        }
                    }
                }
            }

            offset += length
        }
    } catch (error) {
        console.warn('[pdf-assembly] EXIF 解析失败:', error)
    }
    return 1
}

function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (blob) => {
                if (blob) resolve(blob)
                else reject(new Error('图片编码失败'))
            },
            type,
            quality
        )
    })
}

async function decodeImage(file) {
    if (typeof createImageBitmap === 'function') {
        try {
            const bitmap = await createImageBitmap(file, {imageOrientation: 'from-image'})
            return {
                width: bitmap.width,
                height: bitmap.height,
                draw(ctx, width, height) {
                    ctx.drawImage(bitmap, 0, 0, width, height)
                },
                close() {
                    bitmap.close?.()
                }
            }
        } catch (error) {
            // 某些浏览器不支持 imageOrientation 参数，继续走 <img> 兜底
        }
    }

    const url = URL.createObjectURL(file)
    const image = new Image()
    image.decoding = 'async'
    image.src = url
    await image.decode()
    return {
        width: image.naturalWidth,
        height: image.naturalHeight,
        draw(ctx, width, height) {
            ctx.drawImage(image, 0, 0, width, height)
        },
        close() {
            URL.revokeObjectURL(url)
        }
    }
}

function hasAlphaChannel(source, width, height, type) {
    if (type === 'jpeg' || type === 'bmp') return false

    try {
        const size = 64
        const canvas = document.createElement('canvas')
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext('2d', {willReadFrequently: true})
        const ratio = Math.min(size / width, size / height)
        const drawWidth = Math.max(1, Math.round(width * ratio))
        const drawHeight = Math.max(1, Math.round(height * ratio))
        source.draw(ctx, drawWidth, drawHeight)
        const data = ctx.getImageData(0, 0, drawWidth, drawHeight).data
        canvas.width = 0
        canvas.height = 0
        for (let i = 3; i < data.length; i += 4) {
            if (data[i] < 250) return true
        }
    } catch (error) {
        console.warn('[pdf-assembly] 透明通道检测失败:', error)
    }
    return false
}

/**
 * 将图片规范化为 pdf-lib 可直接嵌入的 JPEG/PNG
 * @param {File} file
 * @param {{maxDimension?:number}} [options]
 * @returns {Promise<{format:'jpeg'|'png', bytes:Uint8Array, width:number, height:number, blob:Blob}>}
 */
export async function normalizeImage(file, options = {}) {
    const maxDimension = options.maxDimension || MAX_IMAGE_DIMENSION
    const bytes = new Uint8Array(await file.arrayBuffer())
    const type = sniffImageType(bytes) || (file.type.startsWith('image/') ? file.type.slice(6) : '')
    const extensionType = EXT_MIME[getFileExtension(file.name)]?.slice(6)

    const detected = type || extensionType
    if (!detected || !['jpeg', 'png', 'webp', 'bmp', 'gif', 'avif'].includes(detected)) {
        throw new Error(`不支持的图片格式：${file.name}（HEIC/SVG 暂不支持）`)
    }

    const decoded = await decodeImage(file)
    const orientation = detected === 'jpeg' ? getJpegOrientation(bytes) : 1
    const needsResize = Math.max(decoded.width, decoded.height) > maxDimension
    const canKeepOriginal =
        ((detected === 'jpeg' && orientation === 1) || detected === 'png') &&
        !needsResize &&
        decoded.width > 0 &&
        decoded.height > 0

    if (canKeepOriginal) {
        const originalType = detected === 'png' ? 'image/png' : 'image/jpeg'
        const blob = new Blob([bytes], {type: originalType})
        const result = {
            format: detected === 'png' ? 'png' : 'jpeg',
            bytes,
            width: decoded.width,
            height: decoded.height,
            blob
        }
        decoded.close()
        return result
    }

    const scale = Math.min(1, maxDimension / Math.max(decoded.width, decoded.height))
    const width = Math.max(1, Math.round(decoded.width * scale))
    const height = Math.max(1, Math.round(decoded.height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height

    try {
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('无法创建图片画布')

        decoded.draw(ctx, width, height)

        const alpha = hasAlphaChannel(decoded, width, height, detected)
        const format = alpha ? 'png' : 'jpeg'
        const blob = await canvasToBlob(
            canvas,
            format === 'png' ? 'image/png' : 'image/jpeg',
            0.9
        )
        const normalizedBytes = new Uint8Array(await blob.arrayBuffer())

        return {format, bytes: normalizedBytes, width, height, blob}
    } finally {
        decoded.close()
        canvas.width = 0
        canvas.height = 0
    }
}

/**
 * 读取图片预览（浏览器会自动应用 EXIF 方向）
 * @param {File} file
 * @returns {Promise<{url:string,width:number,height:number,release:()=>void}>}
 */
export async function readImagePreview(file) {
    const url = URL.createObjectURL(file)
    try {
        const image = new Image()
        image.decoding = 'async'
        image.src = url
        await image.decode()
        return {
            url,
            width: image.naturalWidth,
            height: image.naturalHeight,
            release: () => URL.revokeObjectURL(url)
        }
    } catch (error) {
        URL.revokeObjectURL(url)
        throw new Error(`无法读取图片：${file.name}`)
    }
}
