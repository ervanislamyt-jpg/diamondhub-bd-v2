// এখন সব তথ্য MongoDB Atlas-এর ফ্রি ডাটাবেসে জমা থাকে — সার্ভার রিস্টার্ট/ঘুম থেকে জাগলেও
// ডেটা হারাবে না, কারণ এটা Render-এর নিজের (ephemeral) ফাইল সিস্টেমে না, বাইরের ডাটাবেসে থাকে।
const { MongoClient } = require("mongodb");

const MONGODB_URI = process.env.MONGODB_URI;
const DOC_ID = "main"; // পুরো দোকানের তথ্য একটাই ডকুমেন্ট হিসেবে জমা থাকে

const DEFAULTS = {
  settings: {
    shop: "DiamondHub BD",
    notice: "দাম নমুনা। অ্যাডমিন প্যানেল থেকে নিজের দাম বসান।",
    whatsapp: "8801705164935",
    telegram: "",
    pays: [{ name: "bKash", number: "01767952819" }],
    diamonds: [
      { name: "25 ডায়মন্ড", price: 25 },
      { name: "50 ডায়মন্ড", price: 40 },
      { name: "115 ডায়মন্ড", price: 80 },
      { name: "240 ডায়মন্ড", price: 160 },
      { name: "610 ডায়মন্ড", price: 400 },
      { name: "1240 ডায়মন্ড", price: 800 }
    ],
    passes: [
      { name: "Weekly Light", price: 25 },
      { name: "Weekly", price: 119 },
      { name: "Monthly", price: 399 },
      { name: "Level Up Pass", price: 200 }
    ],
    specials: [
      { name: "স্পেশাল ৭৫% বোনাস প্যাক", price: 500, note: "সীমিত সময়ের জন্য, স্টক ফুরিয়ে গেলে বন্ধ হয়ে যাবে" }
    ]
  },
  users: [],   // { phone, pinHash, createdAt, walletBalance }
  orders: [],  // { id, phone, kind, name, price, uid, pay, trx, status, createdAt, updatedAt }
  codes: []    // { code, amount, used, usedBy, usedAt, createdAt }
};

let clientPromise = null;
function getClient() {
  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI দেওয়া নেই। Render-এর Environment Variables-এ এটা বসান।");
  }
  if (!clientPromise) {
    const client = new MongoClient(MONGODB_URI);
    clientPromise = client.connect().then(() => client);
  }
  return clientPromise;
}

async function getCollection() {
  const client = await getClient();
  const db = client.db(process.env.MONGODB_DB || "diamondhub");
  return db.collection("store");
}

async function read() {
  const col = await getCollection();
  const doc = await col.findOne({ _id: DOC_ID });
  if (!doc) {
    const fresh = Object.assign({ _id: DOC_ID }, JSON.parse(JSON.stringify(DEFAULTS)));
    await col.insertOne(fresh);
    return fresh;
  }
  return doc;
}

// একই সময়ে একাধিক লেখা এলে একটার পর একটা হয়, যাতে ডেটা এলোমেলো না হয়
let writeChain = Promise.resolve();
function write(data) {
  writeChain = writeChain.then(async () => {
    const col = await getCollection();
    const toSave = Object.assign({}, data);
    delete toSave._id;
    await col.replaceOne({ _id: DOC_ID }, Object.assign({ _id: DOC_ID }, toSave), { upsert: true });
  });
  return writeChain;
}

module.exports = { read, write, DEFAULTS };
