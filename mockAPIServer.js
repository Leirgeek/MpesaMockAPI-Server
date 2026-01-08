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
    console.log(`\n======================================`);
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
    if (req.body && Object.keys(req.body).length) {
        console.log('Body:', JSON.stringify(req.body, null, 2));
    }
    next();
});

// =======================
// Helper Functions
// =======================

/**
 * Generates unique IDs for transactions and conversations
 */
const generateID = (prefix) => {
    const random = Math.random().toString(36).substring(2, 10).toUpperCase();
    return `${prefix}_${random}`;
};

/**
 * Centralized Mobile Number Validation
 */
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

/**
 * Validates Merchant Shortcodes (Paybill/Buy Goods)
 */
const isValidShortcode = (code) => /^\d{5,7}$/.test(code);

// =======================
// API ROUTE HANDLERS
// =======================

/**
 * Generic Disbursement Handler (B2C)
 */
const handleB2CDisbursement = (req, res, carrierName, expectedMccmnc) => {
    const recipient = req.body?.paymentOrderLines?.[0]?.recipient;

    if (!recipient) {
        return res.status(400).json({ 
            ResultCode: "1", 
            ResultDesc: "Failed. Recipient object is required" 
        });
    }

    const { mccmnc, primaryAccountNumber, ccy } = recipient;

    // 1. MCCMNC Validation
    if (mccmnc !== expectedMccmnc) {
        return res.status(400).json({
            ResultCode: "1",
            ResultDesc: `Failed. Invalid mccmnc for ${carrierName}. Expected ${expectedMccmnc}`
        });
    }

    // 2. Number Validation
    if (!validateMobileNumber(primaryAccountNumber, carrierName.toLowerCase())) {
        return res.status(400).json({
            ResultCode: "1",
            ResultDesc: `Failed. Not a valid ${carrierName} number`
        });
    }

    // 3. Currency Validation
    if (ccy !== 404) {
        return res.status(400).json({ ResultCode: "1", ResultDesc: "Failed. Invalid currency" });
    }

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

// 1. SAFARICOM B2C
app.post('/api/safaricom/b2c', (req, res) => {
    handleB2CDisbursement(req, res, 'Safaricom', '63902');
});

// 2. SAFARICOM MERCHANT (Paybill & Buy Goods)
app.post('/api/safaricom/merchant', (req, res) => {
    const data = req.body?.paymentOrderLines?.[0];
    const recipient = data?.recipient;
    const transaction = data?.transaction;

    if (!recipient || !transaction) {
        return res.status(400).json({ ResultCode: "1", ResultDesc: "Invalid Request Structure" });
    }

    const { primaryAccountNumber, mccmnc } = recipient;
    const { ChannelType } = transaction;

    if (mccmnc !== "63902") {
        return res.status(400).json({ ResultCode: "1", ResultDesc: "Invalid mccmnc for Safaricom" });
    }

    let channelName = "";
    const type = parseInt(ChannelType);

    if (type === 2) {
        channelName = "Buy Goods (Till)";
    } else if (type === 4) {
        channelName = "Paybill";
    } else {
        return res.status(400).json({ 
            ResultCode: "1", 
            ResultDesc: "Unsupported ChannelType. Use 2 (Buy Goods) or 4 (Paybill)" 
        });
    }

    if (!isValidShortcode(primaryAccountNumber)) {
        return res.status(400).json({ ResultCode: "1", ResultDesc: `Invalid ${channelName} number` });
    }

    res.json({
        ResultCode: "0",
        ResultDesc: `Success. ${channelName} transaction accepted`,
        ConversationID: generateID('AG'),
        TransactionID: generateID('TX'),
        OriginatorConversationID: req.body.originatorConversationId || generateID('ORG')
    });
});

// 3. AIRTEL B2C
app.post('/api/airtel/b2c', (req, res) => {
    handleB2CDisbursement(req, res, 'Airtel', '63903');
});

// 4. TELKOM B2C
app.post('/api/telkom/b2c', (req, res) => {
    handleB2CDisbursement(req, res, 'Telkom', '63907');
});

// =======================
// SERVER START
// =======================
app.listen(PORT, () => {
    console.log(`\n🚀 Unified Kenyan Mobile Money Mock API running on port ${PORT}`);
    console.log(`----------------------------------------------------------`);
    console.log(`[POST] Safaricom B2C:      http://localhost:${PORT}/api/safaricom/b2c`);
    console.log(`[POST] Safaricom Merchant: http://localhost:${PORT}/api/safaricom/merchant`);
    console.log(`[POST] Airtel B2C:         http://localhost:${PORT}/api/airtel/b2c`);
    console.log(`[POST] Telkom B2C:         http://localhost:${PORT}/api/telkom/b2c`);
    console.log(`----------------------------------------------------------\n`);
});