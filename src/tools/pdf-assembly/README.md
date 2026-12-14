# PDF智能组装台

页面级 PDF 编排工具：以主 PDF 为基础，在任意页面之后插入图片、其他 PDF 或空白页，并支持拖拽排序、删除、复制、旋转，最后导出为新的 PDF。

所有处理都在浏览器本地完成，文件不会上传服务器。

## 功能

- 主 PDF 上传、页数解析、全部页面缩略图
- 加密 PDF 支持：输入密码后使用 qpdf-wasm 在本地真正解密，再进入 pdf-lib 导出链路
- 批量混合插入：
  - PDF：全部页 / 指定页码范围 / 缩略图多选；加密 PDF 可逐项解锁
  - 图片：JPG、PNG、WebP、BMP、GIF（首帧）
  - 空白页：单页或多页
- 插入位置：页面之间、指定页之后、文档末尾
- 页面尺寸：
  - 原始图片尺寸（按 DPI 换算物理尺寸）
  - A3 / A4 / A5 / A6 / Letter / Legal / Tabloid
  - 自定义 mm 尺寸
  - 跟随相邻页尺寸（插入时取快照）
- 图片布局：等比适应 / 等比填充 / 拉伸，支持页面边距
- 页面操作：拖拽排序、删除、复制、顺时针旋转 90°、前后移动
- 导出进度、取消、元数据复制
- 缩略图懒加载、移动端布局、深色模式

## 不包含 / 已知限制

- 导出采用“重建页面”模式：会新建 PDF，再复制页面。原文档的**书签、AcroForm 表单、附件、数字签名、页面标签**不会迁移；页面文字、矢量、字体和清晰度会保留。
- 加密 PDF 需要正确密码；密码错误或 qpdf 不支持的加密方式会提示失败。解密在浏览器 wasm 中完成，密码不会上传。
- 不支持 HEIC/HEIF、SVG 图片。
- 首版不提供撤销/重做、统一全部页面尺寸、A 模式（保留主文档结构）、Web Worker 导出。

## 使用流程

1. 上传主 PDF。
2. 点击“添加内容”，选择 PDF / 图片 / 空白页，必要时选择页码与页面尺寸。
3. 在页面网格中拖拽排序，或通过卡片菜单旋转、复制、删除。
4. 点击“导出 PDF”，等待生成后下载。

## 技术实现

- **pdf-lib**：加载源 PDF、`copyPages` 复制页面、生成图片页/空白页、写入最终文件。
- **pdf.js**：解析页数与页面尺寸、渲染缩略图和页码选择器。
- **@jspawn/qpdf-wasm**：对加密 PDF 和 owner-password-only PDF 做真正的本地解密，保证 pdf-lib 可以写入。使用单线程 wasm 构建，避免 SharedArrayBuffer / COOP-COEP 部署限制。
- **Vue 3 + Vuetify 3**：页面数组驱动 UI，所有编辑操作只改数组，导出时才真正操作 PDF。

### 目录

```text
pdf-assembly/
├── index.vue
├── constants.js
├── components/
│   ├── AssemblyToolbar.vue
│   ├── EmptyState.vue
│   ├── FileDropzone.vue
│   ├── PageGrid.vue
│   ├── PageCard.vue
│   ├── InsertSlot.vue
│   ├── InsertDialog.vue
│   ├── PdfPagePicker.vue
│   ├── PdfPickerPage.vue
│   ├── PageSizeSelector.vue
│   ├── ImageLayoutSettings.vue
│   └── ExportDialog.vue
├── composables/
│   ├── usePdfAssembly.js
│   ├── usePdfSources.js
│   └── usePageThumbnails.js
└── utils/
    ├── page-sizes.js
    ├── page-ranges.js
    ├── image-processor.js
    ├── pdf-thumbnail.js
    ├── assembly-engine.js
    ├── download.js
    └── uid.js
```

### 数据模型

```js
// 文件资源
{
  id, type: 'pdf' | 'image',
  file, name, size,
  pageCount,                                   // PDF
  pages: [{width, height, rotation, rawWidth, rawHeight}], // pt
  image: {width, height, format, bytes, blob, url},        // 图片
  metadata: {title, author, subject, keywords}             // PDF
}

// 页面
{
  id, type: 'pdf' | 'image' | 'blank',
  sourceId, pageIndex,
  rotation: 0 | 90 | 180 | 270,
  options: {
    pageSize, orientation, customMm, referenceSize,
    fit, marginMm, dpi, background, resolvedSize
  }
}
```

`pages` 数组顺序即最终 PDF 顺序；所有 UI 操作使用稳定的 `page.id` 定位，避免插入/删除后索引错位。

### 导出流程

```text
validate → resolveSizes → copy（每个来源一次 copyPages）
→ assemble（按顺序 addPage / 新建图片页 / 空白页）
→ save → done
```

同一来源的页面一次性复制，复用字体、图片等资源；图片每个来源只嵌入一次。

### 安全

- 所有 pdf.js 加载统一走 `src/utils-scripts/pdfjs.js`，本地 worker，`isEvalSupported: false`，缓解 CVE-2024-4367。
- 不依赖 CDN，避免局域网/离线环境不可用。
- 不使用 `ignoreEncryption: true`，避免产生半损坏的 PDF。
- qpdf 解密在 WebAssembly 沙箱内完成，密码只存在于当前页面内存，不会上传。

## 测试

```bash
npm test
```

当前覆盖页面尺寸换算、页码范围解析和核心导出引擎（页面顺序、空白页、图片页、旋转、取消）。

## 性能建议

- 缩略图宽度约 220px，按需渲染，同时最多 2 个。
- pdf.js 文档缓存最多 3 个，淘汰时释放。
- 建议单文档不超过 500 页；超过 500 页会提示，超过 2000 页会拒绝。
- 大图片最长边超过 4096px 时会等比降采样。
- qpdf-wasm 约 1.3MB，首次加载 PDF 时按需加载并缓存；之后解密不再重复下载。
