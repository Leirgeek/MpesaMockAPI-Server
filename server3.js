const express = require('express');
const bodyParser = require('body-parser');

const app = express();
const PORT = 3000;

// =======================
// Configuration & Security
// =======================
const MOCK_AUTH_TOKEN = "Base64_Encoded_Mock_Token_12345";

// =======================
// Middleware
// =======================
app.use(bodyParser.json());

// 1. Authentication Middleware
const checkAuth = (req, res, next) => {
    const authHeader = req.headers['authorization'];

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        console.log('❌ AUTH FAILED: Missing or malformed Authorization header');
        return res.status(401).json({
            ResultCode: "401",
            ResultDesc: "Unauthorized. Missing or invalid Authorization Header"
        });
    }

    const token = authHeader.split(' ')[1];
    if (token !== MOCK_AUTH_TOKEN) {
        console.log(`❌ AUTH FAILED: Invalid Token [${token}]`);
        return res.status(401).json({
            ResultCode: "401",
            ResultDesc: "Unauthorized. Token mismatch"
        });
    }

    next();
};

// 2. Logging Middleware
app.use((req, res, next) => {
    console.log(`\n======================================`);
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    if (req.body && Object.keys(req.body).length) {
        console.log('Request Body:', JSON.stringify(req.body, null, 2));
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

const validateMobileNumber = (number, carrier) => {
    if (!number) return false;
    const clean = number.toString().replace(/\D/g, '');
    const patterns = {
        safaricom: /^(?:254|\+254|0)?(7(?:[0129][0-9]|4[0-34568]|5[789]|6[89])|11[0-5])[0-9]{6}$/,
        airtel:    /^(?:254|\+254|0)?(7(?:3[0-9]|5[0-6]|8[0-9])|10[0-2])[0-9]{6}$/,
        telkom:    /^(?:254|\+254|0)?(77[0-9]|119)[0-9]{6}$/
    };
    return patterns[carrier] ? patterns[carrier].test(clean) : false;
};

const isValidShortcode = (code) => /^\d{5,7}$/.test(code);

// =======================
// REUSABLE DISBURSEMENT LOGIC
// =======================
const handleB2C = (req, res, carrierName, expectedMccmnc) => {
    const recipient = req.body?.paymentOrderLines?.[0]?.recipient;
    if (!recipient) return res.status(400).json({ ResultCode: "1", ResultDesc: "Recipient object missing" });

    const { mccmnc, primaryAccountNumber, ccy } = recipient;

    if (mccmnc !== expectedMccmnc) {
        return res.status(400).json({ ResultCode: "1", ResultDesc: `Invalid mccmnc for ${carrierName}` });
    }

    if (!validateMobileNumber(primaryAccountNumber, carrierName.toLowerCase())) {
        return res.status(400).json({ ResultCode: "1", ResultDesc: `Invalid ${carrierName} mobile number` });
    }

    if (ccy !== 404) {
        return res.status(400).json({ ResultCode: "1", ResultDesc: "Invalid currency. Use 404 for KES" });
    }

    return res.json({
        ResultCode: "0",
        ResultDesc: `Success. ${carrierName} B2C payment accepted`,
        ConversationID: generateID('AG'),
        TransactionID: generateID('TX'),
        OriginatorConversationID: req.body.originatorConversationId || generateID('ORG')
    });
};

// =======================
// API ROUTES
// =======================

/** 1. AUTHENTICATION: Get Token **/
app.get('/api/auth/token', (req, res) => {
    res.json({
        access_token: MOCK_AUTH_TOKEN,
        token_type: "Bearer",
        expires_in: 3600
    });
});

/** 2. SAFARICOM: B2C (Disbursements) **/
app.post('/api/safaricom/b2c', checkAuth, (req, res) => {
    handleB2C(req, res, 'Safaricom', '63902');
});

/** 3. SAFARICOM: Merchant (Paybill/Buy Goods) **/
app.post('/api/safaricom/merchant', checkAuth, (req, res) => {
    const data = req.body?.paymentOrderLines?.[0];
    const recipient = data?.recipient;
    const transaction = data?.transaction;

    if (!recipient || !transaction) {
        return res.status(400).json({ ResultCode: "1", ResultDesc: "Invalid request structure" });
    }

    const type = parseInt(transaction.ChannelType);
    const { primaryAccountNumber, mccmnc } = recipient;

    if (mccmnc !== "63902") {
        return res.status(400).json({ ResultCode: "1", ResultDesc: "Invalid mccmnc for Safaricom" });
    }

    if (type !== 2 && type !== 4) {
        return res.status(400).json({ ResultCode: "1", ResultDesc: "Invalid ChannelType. Use 2 (Buy Goods) or 4 (Paybill)" });
    }

    if (!isValidShortcode(primaryAccountNumber)) {
        return res.status(400).json({ ResultCode: "1", ResultDesc: "Invalid Merchant Shortcode" });
    }

    res.json({
        ResultCode: "0",
        ResultDesc: `Success. ${type === 2 ? 'Buy Goods' : 'Paybill'} transaction accepted`,
        ConversationID: generateID('AG'),
        TransactionID: generateID('TX')
    });
});

/** 4. AIRTEL: B2C **/
app.post('/api/airtel/b2c', checkAuth, (req, res) => {
    handleB2C(req, res, 'Airtel', '63903');
});

/** 5. TELKOM: B2C **/
app.post('/api/telkom/b2c', checkAuth, (req, res) => {
    handleB2C(req, res, 'Telkom', '63907');
});

// =======================
// START SERVER
// =======================
app.listen(PORT, () => {
    console.log(`\n🚀 KENYAN MOBILE MONEY MOCK API LOADED`);
    console.log(`--------------------------------------------------`);
    console.log(`[GET]  Token:      http://localhost:${PORT}/api/auth/token`);
    console.log(`[POST] Safaricom:  http://localhost:${PORT}/api/safaricom/b2c`);
    console.log(`[POST] Merchant:   http://localhost:${PORT}/api/safaricom/merchant`);
    console.log(`[POST] Airtel:     http://localhost:${PORT}/api/airtel/b2c`);
    console.log(`[POST] Telkom:     http://localhost:${PORT}/api/telkom/b2c`);
    console.log(`--------------------------------------------------\n`);
});