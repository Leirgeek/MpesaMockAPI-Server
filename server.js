const express = require('express');
const bodyParser = require('body-parser');
const app = express();
const PORT = 3000;

// =======================
// Middleware
// =======================
app.use(bodyParser.json());
app.use(bodyParser.text({ type: 'text/xml' }));

// Logging Middleware
app.use((req, res, next) => {
    console.log(`\n[${new Date().toISOString()}] ${req.method} ${req.path}`);
    if (Object.keys(req.body).length) {
        console.log('Body:', JSON.stringify(req.body, null, 2));
    }
    next();
});

// =======================
// Helper Functions
// =======================
const generateID = (prefix) => {
    const random = Math.random().toString(36).substring(2, 10).toUpperCase();
    return `${prefix}_${random}`;
};


const validateCarrier = (number, carrier) => {
    if (!number) return false;
    const clean = number.toString().replace(/\D/g, '');
    
    const patterns = {
        safaricom: /^(?:254|\+254|0)?(7(?:[0129][0-9]|4[0-34568]|5[789]|6[89])|11[0-5])[0-9]{6}$/,
        airtel:    /^(?:254|\+254|0)?(7(?:3[0-9]|5[0-6]|8[0-9])|10[0-2])[0-9]{6}$/,
        telkom:    /^(?:254|\+254|0)?(77[0-9]|119)[0-9]{6}$/
    };
    
    return patterns[carrier].test(clean);
};

// Common response logic to keep code DRY (Don't Repeat Yourself)
const handleDisbursement = (req, res, carrierName, expectedMccmnc) => {
    const recipient = req.body?.paymentOrderLines?.[0]?.recipient;

    if (!recipient) {
        return res.status(400).json({ ResultCode: "1", ResultDesc: "Recipient missing" });
    }

    const { mccmnc, primaryAccountNumber, ccy } = recipient;

    // 1. MCCMNC Check
    if (mccmnc !== expectedMccmnc) {
        return res.status(400).json({
            ResultCode: "1",
            ResultDesc: `Failed. Invalid mccmnc for ${carrierName}. Expected ${expectedMccmnc}`
        });
    }

    // 2. Carrier Number Validation
    if (!validateCarrier(primaryAccountNumber, carrierName.toLowerCase())) {
        return res.status(400).json({
            ResultCode: "1",
            ResultDesc: `Failed. ${primaryAccountNumber} is not a valid ${carrierName} number`
        });
    }

    // 3. Currency Check
    if (ccy !== 404) {
        return res.status(400).json({ ResultCode: "1", ResultDesc: "Invalid currency. Use 404" });
    }

    // Success
    return res.json({
        ResultCode: "0",
        ResultDesc: `Success. ${carrierName} payment accepted`,
        ConversationID: generateID('AG'),
        TransactionID: generateID('TX'),
        OriginatorConversationID: req.body.originatorConversationId || generateID('ORG'),
        Recipient: { mccmnc, primaryAccountNumber, ccy }
    });
};

// =======================
// ROUTES
// =======================

// 1. SAFARICOM (M-PESA)
app.post('/api/safaricom/b2c', (req, res) => {
    handleDisbursement(req, res, 'Safaricom', '63902');
});

// 2. AIRTEL MONEY
app.post('/api/airtel/b2c', (req, res) => {
    handleDisbursement(req, res, 'Airtel', '63903');
});

// 3. TELKOM (T-KASH)
app.post('/api/telkom/b2c', (req, res) => {
    handleDisbursement(req, res, 'Telkom', '63907');
});

// =======================
// Start Server
// =======================
app.listen(PORT, () => {
    console.log('==============================================');
    console.log(`Comprehensive Mock API Server running on port ${PORT}`);
    console.log(`Safaricom: http://localhost:${PORT}/api/safaricom/b2c`);
    console.log(`Airtel:    http://localhost:${PORT}/api/airtel/b2c`);
    console.log(`Telkom:    http://localhost:${PORT}/api/telkom/b2c`);
    console.log('==============================================');
});