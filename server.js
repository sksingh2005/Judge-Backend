const connectDB = require('./config/db');
const { loadEnv, getEnv } = require('./config/env');

loadEnv();

const { createApp } = require('./app');

async function startServer() {
    await connectDB();

    const app = createApp();
    const { port } = getEnv();

    app.listen(port, () => {
        console.log(`Backend running on http://localhost:${port}`);
    });
}

startServer().catch((error) => {
    console.error('Fatal startup error:', error);
    process.exit(1);
});
