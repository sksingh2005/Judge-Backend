function requestLogger(req, res, next) {
    console.log(`[${new Date().toISOString()}] Incoming: ${req.method} ${req.url}`);
    next();
}

module.exports = { requestLogger };
