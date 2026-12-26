import { createApp } from 'vue'
import { createPinia } from 'pinia'

import './assets/main.css'
import App from './App.vue'
import router from './router'
import { registerLoadingHooks } from './api/client'
import { useLoadingStore } from './stores/loading'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)

const loadingStore = useLoadingStore(pinia)
registerLoadingHooks({
  onStart: () => loadingStore.startRequest(),
  onEnd: () => loadingStore.endRequest(),
})

app.use(router)
app.mount('#app')
