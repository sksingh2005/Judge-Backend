const dotenv = require('dotenv');

let loaded = false;

function loadEnv() {
    if (loaded) return;
    dotenv.config();
    loaded = true;
}

function getEnv() {
    return {
        nodeEnv: process.env.NODE_ENV || 'development',
        port: Number.parseInt(process.env.PORT, 10) || 5000,
        groqApiKey: process.env.GROQ_API_KEY || '',
        cloudinaryCloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
        cloudinaryApiKey: process.env.CLOUDINARY_API_KEY || '',
        cloudinaryApiSecret: process.env.CLOUDINARY_API_SECRET || ''
    };
}

module.exports = {
    loadEnv,
    getEnv
};
