const Groq = require('groq-sdk');
const cloudinary = require('cloudinary').v2;

function initGroqClient(apiKey) {
    if (!apiKey) {
        console.warn('GROQ_API_KEY is missing. AI features will be disabled.');
        return null;
    }
    return new Groq({ apiKey });
}

function initCloudinary({ cloudName, apiKey, apiSecret }) {
    cloudinary.config({
        cloud_name: cloudName,
        api_key: apiKey,
        api_secret: apiSecret
    });
    return cloudinary;
}

module.exports = {
    initGroqClient,
    initCloudinary
};
