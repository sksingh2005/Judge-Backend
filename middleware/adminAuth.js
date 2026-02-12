const crypto = require('crypto');

function createCheckAdmin() {
    return (req, res, next) => {
        const secret = req.headers['x-admin-secret'];
        const validSecret = process.env.ADMIN_SECRET;

        if (!validSecret) {
            console.error('CRITICAL: ADMIN_SECRET is not set in environment variables.');
            return res.status(500).json({ error: 'Server Configuration Error' });
        }

        if (secret !== validSecret) {
            return res.status(401).json({ error: 'Unauthorized: Invalid Admin Key' });
        }

        const deviceSig = req.cookies['admin_device_sig'];
        const deviceCode = process.env.ADMIN_DEVICE_CODE;

        if (!deviceCode) {
            console.warn('WARNING: ADMIN_DEVICE_CODE not set. Device lock is inactive.');
            return next();
        }

        const expectedSig = crypto.createHmac('sha256', validSecret)
            .update(deviceCode)
            .digest('hex');

        if (deviceSig !== expectedSig) {
            return res.status(403).json({
                error: 'Device not authorized',
                requiresDeviceAuth: true,
                message: 'This key is valid, but this device is not recognized. Please verifying your device.'
            });
        }

        next();
    };
}

function registerDeviceVerificationRoute(app, { adminLimiter }) {
    app.post('/api/chintu-1202/verify-device', adminLimiter, (req, res) => {
        const { secret, deviceCode } = req.body;
        const validSecret = process.env.ADMIN_SECRET;
        const validDeviceCode = process.env.ADMIN_DEVICE_CODE;

        if (!validSecret || !validDeviceCode) {
            return res.status(500).json({ error: 'Server Auth Configuration Missing' });
        }

        if (secret !== validSecret) {
            return res.status(401).json({ error: 'Invalid Admin Secret' });
        }

        if (deviceCode !== validDeviceCode) {
            return res.status(401).json({ error: 'Invalid Device Code' });
        }

        const signature = crypto.createHmac('sha256', validSecret)
            .update(validDeviceCode)
            .digest('hex');

        res.cookie('admin_device_sig', signature, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: 30 * 24 * 60 * 60 * 1000
        });

        res.json({ success: true, message: 'Device Verified Successfully' });
    });
}

module.exports = {
    createCheckAdmin,
    registerDeviceVerificationRoute
};
