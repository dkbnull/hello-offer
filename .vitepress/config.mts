import { defineConfig } from 'vitepress'

const backend = [
  ['01-Java核心', 'Java 核心'],
  ['02-JVM', 'JVM'],
  ['03-并发编程', '并发编程'],
  ['04-Spring', 'Spring'],
  ['05-SpringBoot', 'Spring Boot'],
  ['06-MyBatis', 'MyBatis'],
  ['07-MySQL', 'MySQL'],
  ['08-Redis', 'Redis'],
  ['09-RocketMQ', 'RocketMQ'],
  ['10-分布式', '分布式'],
  ['11-SpringCloud与微服务', 'Spring Cloud 与微服务'],
  ['12-网络与HTTP', '网络与 HTTP'],
  ['13-设计模式', '设计模式'],
]

const frontend = [
  ['01-JavaScript与ES6', 'JavaScript 与 ES6'],
  ['02-CSS', 'CSS'],
  ['03-浏览器原理', '浏览器原理'],
  ['04-Vue', 'Vue'],
  ['05-React', 'React'],
  ['06-前端工程化', '前端工程化'],
]

const devops = [
  ['01-DevOps-CICD-K8s', 'DevOps / CI-CD / K8s'],
  ['02-云原生', '云原生'],
]

const bigdata = [
  ['01-大数据基础', '大数据基础'],
  ['02-湖仓一体', '湖仓一体'],
]

const toSidebar = (dir, items) =>
  items.map(([file, title]) => ({ text: title, link: `/${dir}/${file}` }))

export default defineConfig({
  // 题库正文不依赖原始 HTML，关闭以避免裸泛型 `<T>` 被当作未闭合标签
  markdown: {
    html: false,
    config(md) {
      // 行内代码统一加 v-pre，避免反引号内的 `{{ }}` 被 Vue 当作模板插值
      const defaultCodeInline = md.renderer.rules.code_inline!
      md.renderer.rules.code_inline = (tokens, idx, options, env, self) => {
        tokens[idx].attrSet('v-pre', '')
        return defaultCodeInline(tokens, idx, options, env, self)
      }
    },
  },
  // README.md 仅用于 GitHub/Gitee 仓库首页，不进入站点
  srcExclude: ['README.md'],

  // GitHub Pages 项目站点部署在 dkbnull.github.io/hello-offer/ 子路径下
  base: '/hello-offer/',

  title: 'Hello Offer 面试题库',
  description: '全栈工程师面试八股文题库：Java、并发、Spring、MySQL、Redis、分布式、RocketMQ、设计模式、前端、DevOps、云原生、大数据、湖仓一体',
  head: [['link', { rel: 'icon', type: 'image/svg+xml', href: '/hello-offer/logo.svg' }]],
  lang: 'zh-CN',

  themeConfig: {
    siteTitle: 'Hello Offer',
    nav: [
      { text: '后端', link: '/backend/01-Java核心' },
      { text: '前端', link: '/frontend/01-JavaScript与ES6' },
      { text: 'DevOps', link: '/devops/01-DevOps-CICD-K8s' },
      { text: '大数据', link: '/bigdata/01-大数据基础' },
      {
        text: '仓库',
        items: [
          { text: 'GitHub', link: 'https://github.com/dkbnull/hello-offer' },
          { text: 'Gitee', link: 'https://gitee.com/dkbnull/hello-offer' },
        ],
      },
    ],

    sidebar: [
      {
        text: '后端主线',
        collapsed: false,
        items: toSidebar('backend', backend),
      },
      {
        text: '前端扩展',
        collapsed: true,
        items: toSidebar('frontend', frontend),
      },
      {
        text: 'DevOps',
        collapsed: true,
        items: toSidebar('devops', devops),
      },
      {
        text: '大数据 / 湖仓一体',
        collapsed: true,
        items: toSidebar('bigdata', bigdata),
      },
    ],

    outline: { level: [2, 3], label: '本页目录' },
    docFooter: { prev: '上一篇', next: '下一篇' },
    returnToTopLabel: '回到顶部',
    sidebarMenuLabel: '目录',
    lastUpdated: {
      text: '最后更新',
      formatOptions: { dateStyle: 'short', timeStyle: 'short' },
    },

    search: {
      provider: 'local',
      options: {
        translations: {
          button: { buttonText: '搜索题目', buttonAriaLabel: '搜索' },
          modal: {
            noResultsText: '没有找到相关题目',
            resetButtonTitle: '清空关键字',
            footer: { selectText: '选择', navigateText: '切换', closeText: '关闭' },
          },
        },
        miniSearch: {
          options: {
            // 中文按单字切分，英文按单词切分
            tokenize: (text) =>
              text.toLowerCase().match(/[a-z0-9]+|[\u4e00-\u9fff]/g) ?? [],
          },
          searchOptions: { fuzzy: 0.2, prefix: true },
        },
      },
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/dkbnull/hello-offer' },
    ],

    footer: {
      message: '基于 MIT 协议开源',
      copyright: 'Hello Offer 面试题库',
    },
  },
})
