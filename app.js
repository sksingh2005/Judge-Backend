const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const validator = require('validator');
const mongoose = require('mongoose');

const Question = require('./models/Question');
const Company = require('./models/Company');
const CompanyImage = require('./models/CompanyImage');
const Feedback = require('./models/Feedback');

const { sanitizeString, sanitizeText, sanitizeDifficulty, sanitizeTopic, sanitizeSlug } = require('./utils/sanitizers');
const { createObjectIdValidator } = require('./utils/objectId');
const { createCheckAdmin, registerDeviceVerificationRoute } = require('./middleware/adminAuth');
const { requestLogger } = require('./middleware/requestLogger');
const { globalErrorHandler } = require('./middleware/errorHandler');
const { createGlobalLimiter, createAdminLimiter } = require('./config/rateLimit');
const { initGroqClient, initCloudinary } = require('./config/services');
const { registerRoutes } = require('./routes');
const { getEnv } = require('./config/env');

function createApp() {
    const env = getEnv();
    const groq = initGroqClient(env.groqApiKey);
    const cloudinary = initCloudinary({
        cloudName: env.cloudinaryCloudName,
        apiKey: env.cloudinaryApiKey,
        apiSecret: env.cloudinaryApiSecret
    });

    const app = express();

    app.use(requestLogger);
    app.use(cors());
    app.use(express.json({ limit: '200mb' }));
    app.use(express.urlencoded({ extended: true, limit: '200mb' }));
    app.use(cookieParser());

    const globalLimiter = createGlobalLimiter();
    const adminLimiter = createAdminLimiter();
    app.use(globalLimiter);

    const checkAdmin = createCheckAdmin();
    const isValidObjectId = createObjectIdValidator(mongoose);

    registerDeviceVerificationRoute(app, { adminLimiter });
    app.use('/api/chintu-1202', adminLimiter);

    registerRoutes(app, {
        mongoose,
        validator,
        Question,
        Company,
        CompanyImage,
        Feedback,
        cloudinary,
        groq,
        checkAdmin,
        isValidObjectId,
        sanitizeString,
        sanitizeText,
        sanitizeDifficulty,
        sanitizeTopic,
        sanitizeSlug
    });

    app.use(globalErrorHandler);
    return app;
}

module.exports = { createApp };
