function globalErrorHandler(err, req, res, next) {
    console.error('Global Error Caught:', err.message);
    if (err.type === 'entity.too.large') {
        return res.status(413).json({ error: 'Image too large (Payload > 200MB). Try fewer/smaller images.' });
    }
    if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
        return res.status(400).json({ error: 'Invalid JSON format in request.' });
    }
    return res.status(500).json({ error: `Global Server Error: ${err.message}` });
}

module.exports = { globalErrorHandler };
