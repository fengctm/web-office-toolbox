// 工具配置系统
// 每个工具的配置格式：
// {
//   code: '工具代码',
//   name: '工具名称',
//   icon: 'Vuetify图标',
//   description: '工具描述',
//   enabled: true,  // 是否启用
//   component: () => import('工具组件路径')
// }

export const toolsConfig = [
    // PDF 工具系列
    {
        code: 'pdf-to-image',
        name: 'PDF转图片',
        icon: 'mdi-file-pdf-box',
        description: '将PDF文件转换为高质量图片，支持JPG/PNG/WEBP格式，本地处理保护隐私',
        enabled: true,
        category: 'PDF工具',
        tags: ['PDF', '图片', '转换', '本地处理'],
        component: () => import('../tools/pdf-to-image/index.vue')
    },
    {
        code: 'image-to-pdf',
        name: '图片转PDF',
        icon: 'mdi-image',
        description: '将图片转换为PDF文件',
        enabled: true,
        category: 'PDF工具',
        tags: ['图片', 'PDF', '转换'],
        component: () => import('../tools/image-to-pdf/index.vue')
    },
    {
        code: 'pdf-watermark',
        name: 'PDF添加水印',
        icon: 'mdi-watermark',
        description: '为PDF文件添加水印',
        enabled: true,
        category: 'PDF工具',
        tags: ['PDF', '水印', '添加'],
        component: () => import('../tools/pdf-watermark/index.vue')
    },
    {
        code: 'pdf-compress',
        name: 'PDF压缩',
        icon: 'mdi-zip-box',
        description: '压缩PDF文件大小',
        enabled: true,
        category: 'PDF工具',
        tags: ['PDF', '压缩', '优化'],
        component: () => import('../tools/pdf-compress/index.vue')
    },
    {
        code: 'pdf-assembly',
        name: 'PDF智能组装台',
        icon: 'mdi-file-document-multiple-outline',
        description: '页面级 PDF 编排：在任意页后插入 PDF、图片或空白页，支持密码 PDF 解密、拖拽排序、删除、复制、旋转，保留原始文字与矢量，纯前端本地处理',
        enabled: true,
        category: 'PDF工具',
        tags: ['PDF', '页面编排', '插入', '排序', '合并', '密码', '本地处理'],
        component: () => import('../tools/pdf-assembly/index.vue')
    },
    {
        code: 'pdf-split',
        name: 'PDF拆分工具',
        icon: 'mdi-content-cut',
        description: '上传 PDF 后勾选需要的页面，导出为一份新的 PDF；支持密码 PDF，保留文字与矢量，纯前端本地处理',
        enabled: true,
        category: 'PDF工具',
        tags: ['PDF', '拆分', '提取', '页面', '密码', '本地处理'],
        component: () => import('../tools/pdf-split/index.vue')
    },
    // 其他工具
    {
        code: 'markdown-to-word',
        name: 'Markdown转Word',
        icon: 'mdi-language-markdown',
        description: '将Markdown转换为Word格式富文本，支持实时预览和一键复制，可直接粘贴到Word保持格式',
        enabled: true,
        category: '文档处理',
        tags: ['Markdown', 'Word', '富文本', '实时预览', '复制'],
        component: () => import('../tools/markdown-to-word/index.vue')
    },
    {
        code: 'svg-to-image',
        name: 'SVG转图片',
        icon: 'mdi-svg',
        description: '将SVG转换为图片格式',
        enabled: true,
        category: '图片处理',
        tags: ['SVG', '图片', '转换'],
        component: () => import('../tools/svg-to-image/index.vue')
    },
    {
        code: 'image-compressor',
        name: '图片压缩',
        icon: 'mdi-image-minus',
        description: '压缩图片文件大小，支持多种格式，本地处理保护隐私',
        enabled: true,
        category: '图片处理',
        tags: ['图片', '压缩', '优化', '本地处理'],
        component: () => import('../tools/image-compressor/index.vue')
    },
    // {
    //     code: 'lan-transfer',
    //     name: '局域网互传',
    //     icon: 'mdi-network',
    //     description: '局域网内文件传输',
    //     enabled: true,
    //     category: '文件传输',
    //     tags: ['局域网', '传输', '文件'],
    //     component: () => import('../tools/lan-transfer/index.vue')
    // },
    {
        code: 'image-split',
        name: '图片分割',
        icon: 'mdi-image-filter-hdr',
        description: '将图片按指定规则分割成多个小图',
        enabled: true,
        category: '图片处理',
        tags: ['图片', '分割', '切割'],
        component: () => import('../tools/image-split/index.vue')
    },
    // {
    //     code: 'score-calculator',
    //     name: '分数计算',
    //     icon: 'mdi-calculator',
    //     description: '支持分数运算、转换和化简',
    //     enabled: true,
    //     category: '数学计算',
    //     tags: ['分数', '计算', '数学'],
    //     component: () => import('../tools/score-calculator/index.vue')
    // },
    // {
    //     code: 'ai-prompt-generator',
    //     name: 'AI提示词生成器',
    //     icon: 'mdi-robot',
    //     description: '帮助生成高质量的AI提示词',
    //     enabled: true,
    //     category: 'AI工具',
    //     tags: ['AI', '提示词', '生成'],
    //     component: () => import('../tools/ai-prompt-generator/index.vue')
    // },
    {
        code: 'color-generator',
        name: '色彩生成器',
        icon: 'mdi-palette',
        description: '输入主色调，自动生成辅助色、活动色、禁用色、对立色、背景色等完整配色方案，支持RGB/Hex/HSL多种格式一键复制',
        enabled: true,
        category: '开发工具',
        tags: ['颜色', '配色', '设计', '色彩', '生成器'],
        component: () => import('../tools/color-generator/index.vue')
    },
    {
        code: 'base64-converter',
        name: 'Base64转换器',
        icon: 'mdi-code-braces',
        description: '支持图片(JPEG/WebP/PNG)和文本转换为Base64格式，提供一键复制功能',
        enabled: true,
        category: '开发工具',
        tags: ['Base64', '编码', '转换', '图片'],
        component: () => import('../tools/base64-converter/index.vue')
    },
    {
        code: 'image-to-icon',
        name: '图片转图标',
        icon: 'mdi-image-size-select-large',
        description: '将图片裁切为正方形并生成各种尺寸的图标，支持PNG、WebP、ICO、SVG格式，适用于网站favicon、iOS和Android应用图标',
        enabled: true,
        category: '图片处理',
        tags: ['图标', '转换', '裁切', '多格式', 'favicon', 'iOS', 'Android'],
        component: () => import('../tools/image-to-icon/index.vue')
    },
    {
        code: 'image-converter',
        name: '图片格式转换',
        icon: 'mdi-image-sync',
        description: '基于 Rust + WebAssembly 实现真正的像素级编解码转换，支持几乎所有常见图片格式转为 JPEG/PNG/WebP，支持批量转换',
        enabled: true,
        category: '图片处理',
        tags: ['图片', '格式', '转换', 'WebAssembly', 'Rust', 'JPEG', 'PNG', 'WebP', '批量'],
        component: () => import('../tools/image-converter/index.vue')
    },
    {
        code: 'code-analyzer',
        name: '代码项目分析',
        icon: 'mdi-file-tree-outline',
        description: '分析代码项目结构，统计各类型文件行数与占比，支持文件树、图表可视化、导出报告。纯前端处理，代码不会上传到服务器',
        enabled: true,
        category: '开发工具',
        tags: ['代码', '分析', '统计', '行数', '文件树', '项目'],
        component: () => import('../tools/code-analyzer/index.vue')
    },
    {
        code: 'character-random-generator',
        name: '字符随机生成器',
        icon: 'mdi-shuffle-variant',
        description: '生成随机字符序列，支持数字、字母、大小写、简单/复杂符号组合，内置验证码和密码预设，可用于生成强密码和验证码',
        enabled: true,
        category: '开发工具',
        tags: ['随机', '密码', '验证码', '生成器', '安全'],
        component: () => import('../tools/character-random-generator/index.vue')
    }
]

// 工具注册器
export const toolRegistry = {
    // 获取所有启用的工具
    getEnabledTools() {
        return toolsConfig.filter(tool => tool.enabled)
    },

    // 根据代码获取工具
    getToolByCode(code) {
        return toolsConfig.find(tool => tool.code === code && tool.enabled)
    },

    // 添加新工具（动态注册）
    registerTool(toolConfig) {
        if (!toolConfig.code || !toolConfig.name || !toolConfig.component) {
            console.error('工具配置缺少必要字段', toolConfig)
            return false
        }

        // 检查是否已存在
        const exists = toolsConfig.find(t => t.code === toolConfig.code)
        if (exists) {
            console.warn(`工具 ${toolConfig.code} 已存在，将被覆盖`)
            const index = toolsConfig.findIndex(t => t.code === toolConfig.code)
            toolsConfig[index] = {...toolConfig, enabled: toolConfig.enabled !== false}
        } else {
            toolsConfig.push({...toolConfig, enabled: toolConfig.enabled !== false})
        }

        return true
    },

    // 启用/禁用工具
    toggleTool(code, enabled) {
        const tool = toolsConfig.find(t => t.code === code)
        if (tool) {
            tool.enabled = enabled
            return true
        }
        return false
    }
}

export default toolsConfig
