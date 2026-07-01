// Thin wrapper around Chapa's REST API.
// Docs: https://developer.chapa.co/

const axios = require("axios");

const CHAPA_BASE = "https://api.chapa.co/v1";

function client() {
  const secretKey = process.env.CHAPA_SECRET_KEY;
  if (!secretKey || secretKey.includes("xxxx")) {
    throw new Error(
      "CHAPA_SECRET_KEY is not set. Copy .env.example to .env and add your real Chapa secret key."
    );
  }
  return axios.create({
    baseURL: CHAPA_BASE,
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/json",
    },
    timeout: 20000,
  });
}

// Creates a Chapa checkout session. Returns { checkout_url, tx_ref }.
async function initializeTransaction({
  amount,
  currency,
  email,
  first_name,
  last_name,
  phone_number,
  tx_ref,
  callback_url,
  return_url,
  title,
  description,
}) {
  const body = {
    amount: String(amount),
    currency,
    email,
    first_name,
    last_name,
    phone_number,
    tx_ref,
    callback_url,
    return_url,
    customization: {
      title: title?.slice(0, 16), // Chapa limits title length
      description,
    },
  };

  const res = await client().post("/transaction/initialize", body).catch((err) => {
    // Chapa returns a 400 with a helpful message/errors payload — surface that
    // instead of letting axios throw its generic "Request failed with status
    // code 400", which hides the actual reason. The "message" field can be
    // either a plain string OR an object of per-field validation errors, so
    // handle both.
    const raw = err.response?.data?.message ?? err.response?.data?.errors;
    const chapaMsg =
      typeof raw === "string" ? raw : raw ? JSON.stringify(raw) : err.message;
    throw new Error(`Chapa rejected the request: ${chapaMsg}`);
  });
  if (res.data?.status !== "success") {
    throw new Error(res.data?.message || "Chapa failed to initialize the transaction");
  }
  return { checkout_url: res.data.data.checkout_url, tx_ref };
}

// Verifies a transaction by tx_ref. Returns Chapa's verification payload.
async function verifyTransaction(tx_ref) {
  const res = await client()
    .get(`/transaction/verify/${encodeURIComponent(tx_ref)}`)
    .catch((err) => {
      const chapaMsg = err.response?.data?.message || err.message;
      throw new Error(`Chapa verification failed: ${chapaMsg}`);
    });
  return res.data;
}

module.exports = { initializeTransaction, verifyTransaction };
