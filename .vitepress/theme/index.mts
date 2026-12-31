import DefaultTheme from 'vitepress/theme'
import { h } from 'vue'
import ProgressBar from './ProgressBar.vue'
import './custom.css'

export default {
  extends: DefaultTheme,
  Layout() {
    // 挂载路由切换进度条，给侧边栏点击即时视觉反馈
    return h(DefaultTheme.Layout, null, {
      'layout-top': () => h(ProgressBar),
    })
  },
}
