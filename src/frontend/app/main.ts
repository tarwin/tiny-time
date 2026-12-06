import { createApp } from 'vue';
import '../styles/common.css';
import '../styles/app.css';
import { setupPage } from '../lib/page';
import App from './App.vue';

setupPage();
createApp(App).mount('#app');
