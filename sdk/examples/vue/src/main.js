import { createApp } from "vue";
// Register the <ai-chatbot-widget> custom element (side effect of importing the SDK).
import "chatbot-widget-sdk";
import App from "./App.vue";

createApp(App).mount("#app");
