const dotenv = require("dotenv");

const appRoot = process.env.APP_ROOT || "/opt/plataforma-ambiental";
const envDir = process.env.APP_ENV_DIR || "/etc/plataforma-ambiental";
const cwd = process.env.APP_CURRENT_PATH || `${appRoot}/current`;
const envFile = process.env.APP_ENV_FILE || `${envDir}/app.env`;
const applicationEnv = dotenv.config({ path: envFile }).parsed || {};
const appName = process.env.WATCHDOG_APP_NAME || applicationEnv.WATCHDOG_APP_NAME || "plataforma-ambiental";
if (!/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(appName)) {
  throw new Error("WATCHDOG_APP_NAME inválido");
}

module.exports = {
  apps: [
    {
      name: appName,
      cwd,
      script: "dist/index.js",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      min_uptime: "15s",
      max_restarts: 10,
      restart_delay: 3000,
      exp_backoff_restart_delay: 100,
      max_memory_restart: "750M",
      kill_timeout: 35000,
      listen_timeout: 10000,
      wait_ready: false,
      time: true,
      env_production: {
        ...applicationEnv,
        NODE_ENV: "production",
      },
    },
  ],
};
