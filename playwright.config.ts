import {defineConfig,devices} from '@playwright/test';

const baseURL=process.env.NLBS_BASE_URL||'http://127.0.0.1:3100';
export default defineConfig({
  testDir:'tests/e2e',timeout:120000,expect:{timeout:15000},fullyParallel:false,workers:1,reporter:'list',
  use:{baseURL,trace:'retain-on-failure'},
  projects:[{name:'chromium',use:{...devices['Desktop Chrome']}}],
  webServer:process.env.NLBS_BASE_URL?undefined:{command:'npm run start -- --hostname 127.0.0.1 --port 3100',url:baseURL,
    timeout:120000,reuseExistingServer:false,env:{NLBS_DEMO:'1',APP_ORIGIN:baseURL,TELEGRAM_BOT_TOKEN:'000000:TEST_LOCAL_PLAYWRIGHT_TOKEN_DO_NOT_USE',TELEGRAM_WEBHOOK_SECRET:'test_local_playwright_webhook_secret_123456'}}
});
