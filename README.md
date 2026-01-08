# mockAPIServer.js — Mock Kenyan Mobile Money API

This document explains how to run the mock API in `mockAPIServer.js`, the available endpoints, request/response shapes, validation rules, and other important notes.

**Quick Start**
- Prerequisites: `node` (v14+ recommended) and `npm` installed.
- Install dependencies (if not already):

```bash
npm install
```

-- Run the server directly:

```bash
node mockAPIServer.js
```

The server listens on port `3000` by default and prints the available POST endpoints on startup.

**Note:** The repository `package.json` `start` script runs `server.js` by default. To run `mockAPIServer.js` via npm you can add a script in `package.json`:

```json
"scripts": {
  "start:mockAPIServer": "node mockAPIServer.js"
}
```

Then run:

```bash
npm run start:mockAPIServer
```

**Endpoints (all POST)**
- `/api/safaricom/b2c` — Safaricom B2C disbursement 
- `/api/safaricom/merchant` — Safaricom merchant transaction (Paybill / Buy Goods)
- `/api/airtel/b2c` — Airtel B2C disbursement 
- `/api/telkom/b2c` — Telkom B2C disbursement 

Full path examples printed on startup:
- `http://localhost:3000/api/safaricom/b2c`
- `http://localhost:3000/api/safaricom/merchant`
- `http://localhost:3000/api/airtel/b2c`
- `http://localhost:3000/api/telkom/b2c`

**Content Types**
- The server expects JSON bodies for these endpoints. Use `Content-Type: application/json`.


**Common request structure**
The server commonly expects a `paymentOrderLines` array with objects containing `recipient` and (for merchant) `transaction`. Example minimal structure for B2C endpoints:

```json
{
  "originatorConversationId": "optional",
  "paymentOrderLines": [
    {
      "recipient": {
        "primaryAccountNumber": "0790123456",
        "mccmnc": "63902",
        "ccy": 404
      }
    }
  ]
}
```

For the merchant endpoint (`/api/safaricom/merchant`) the `paymentOrderLines[0]` should include both `recipient` and `transaction` objects. Example:

```json
{
  "originatorConversationId": "ORG_123",
  "paymentOrderLines": [
    {
      "recipient": { "primaryAccountNumber": "12345", "mccmnc": "63902" },
      "transaction": { "ChannelType": "4" }
    }
  ]
}
```

**Validation rules implemented**
- Mobile network `mccmnc` expected values:
  - Safaricom: `63902`
  - Airtel: `63903`
  - Telkom: `63907`
- Currency is validated as numeric `ccy === 404` (Kenya Shilling numeric code).
- Mobile number validation uses regex per carrier rules (see source).
- Merchant `primaryAccountNumber` must be 5–7 digits (shortcode / till / paybill).
- Merchant `ChannelType` must be `2` (Buy Goods / Till) or `4` (Paybill). Other values return 400.

**Responses**
- Successful B2C response (HTTP 200 JSON):

```json
{
  "ResultCode": "0",
  "ResultDesc": "Success. Safaricom payment accepted",
  "ConversationID": "AG_...",
  "TransactionID": "TX_...",
  "OriginatorConversationID": "ORG_...",
  "Recipient": { "mccmnc": "63902", "primaryAccountNumber": "...", "ccy": 404 }
}
```

- Successful merchant response (HTTP 200 JSON):

```json
{
  "ResultCode": "0",
  "ResultDesc": "Success. Paybill transaction accepted",
  "ConversationID": "AG_...",
  "TransactionID": "TX_...",
  "OriginatorConversationID": "ORG_..."
}
```

- Validation failures return HTTP 400 with `ResultCode: "1"` and `ResultDesc` describing the error.

**Logging**
- The server includes a logging middleware that prints method, path, timestamp, and JSON body (if present) to the console. Useful for debugging requests.

**Examples (curl)**
Safaricom B2C (replace numbers as needed):

```bash
curl -X POST http://localhost:3000/api/safaricom/b2c \
  -H "Content-Type: application/json" \
  -d '{
    "paymentOrderLines": [{
      "recipient": {"primaryAccountNumber":"0712345678","mccmnc":"63902","ccy":404}
    }]
  }'
```

Safaricom Merchant (Paybill, ChannelType=4):

```bash
curl -X POST http://localhost:3000/api/safaricom/merchant \
  -H "Content-Type: application/json" \
  -d '{
    "paymentOrderLines": [{
      "recipient": {"primaryAccountNumber":"123456","mccmnc":"63902"},
      "transaction": {"ChannelType":"4"}
    }]
  }'
```

**Important notes & troubleshooting**
- To run `mockAPIServer.js`, either run `node mockAPIServer.js` directly or add an npm script as shown above.
- If `express` or `body-parser` are missing, run `npm install` to install dependencies defined in `package.json`.
- The server currently uses a fixed port `3000`. To run on another port, modify `PORT` inside `mockAPIServer.js`.
- The validation regexes are conservative; if your test numbers are rejected, verify they match the carrier patterns.

---

Repository files referenced:
- [mockAPIServer.js](mockAPIServer.js)
- [package.json](package.json)

Created for: mockAPIServer.js — README_SERVER2.md
