const rateLimit = require('express-rate-limit');

function createGlobalLimiter() {
    return rateLimit({
        windowMs: 1 * 60 * 1000,
        max: 100,
        message: 'Too many requests from this IP, please try again later.'
    });
}

function createAdminLimiter() {
    return rateLimit({
        windowMs: 15 * 60 * 1000,
        max: 30,
        message: 'Too many admin attempts, please try again later.'
    });
}

module.exports = {
    createGlobalLimiter,
    createAdminLimiter
};
