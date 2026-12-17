import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import { loadRecParser } from './lib/recording'
import { loadZip } from './lib/zip'

const app = createApp(App)

app.use(createPinia())

app.mount('#app')

// Loaded in the background, so they are likely ready by the time they are needed
window.addEventListener(
  'load',
  () => {
    void loadRecParser()
    void loadZip()
  },
  { once: true }
)
