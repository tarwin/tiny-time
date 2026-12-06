import { createApp } from 'vue';
import '../styles/common.css';
import '../styles/popover.css';
import { setupPage } from '../lib/page';
import Popover from './Popover.vue';

setupPage();
createApp(Popover).mount('#popover');
