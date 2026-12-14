import {saveAs} from 'file-saver'

/**
 * 下载 PDF，兼容 iOS Safari
 * @param {Uint8Array|Blob} input
 * @param {string} fileName
 */
export function downloadPdf(input, fileName) {
    const blob = input instanceof Blob ? input : new Blob([input], {type: 'application/pdf'})
    const isIOS =
        /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

    if (isIOS) {
        const url = URL.createObjectURL(blob)
        window.location.href = url
        setTimeout(() => URL.revokeObjectURL(url), 5000)
        return
    }

    saveAs(blob, fileName)
}
