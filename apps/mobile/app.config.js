// app.json holds everything. Only the web copy that the dashboard serves at /app gets a base path (scripts/phone-web.mjs sets it).
module.exports = ({ config }) => (process.env.HBZ_WEB_BASE ? { ...config, experiments: { ...config.experiments, baseUrl: process.env.HBZ_WEB_BASE } } : config)
