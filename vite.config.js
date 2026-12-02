const { defineConfig } = require('vite');
const { apiHandler } = require('./server');

module.exports = defineConfig({
  root: 'public',
  publicDir: false,
  plugins: [{
    name: 'service-usage-api',
    configureServer(server) { server.middlewares.use(apiHandler); },
  }],
  server: { port: Number(process.env.PORT || 3000), strictPort: true },
});
