// খুব ছোট দোকানের জন্য সাধারণ ফাইল-ভিত্তিক ডাটাবেস।
// সব তথ্য data/store.json ফাইলে জমা থাকে। বড় দোকান হলে পরে PostgreSQL/MySQL-এ সরানো ভালো।
const fs = require("fs");
const path = require("path");

const FILE = path.join(__dirname, "data", "store.json");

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

function ensureFile() {
  const dir = path.dirname(FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(FILE)) {
    fs.writeFileSync(FILE, JSON.stringify(DEFAULTS, null, 2));
  }
}

function read() {
  ensureFile();
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch (e) {
    return JSON.parse(JSON.stringify(DEFAULTS));
  }
}

// লেখার সময় একটার পর একটা কাজ করে, যাতে দুটো লেখা একসাথে চলে ফাইল নষ্ট না করে।
let writeChain = Promise.resolve();
function write(data) {
  writeChain = writeChain.then(
    () =>
      new Promise((resolve, reject) => {
        const tmp = FILE + ".tmp";
        fs.writeFile(tmp, JSON.stringify(data, null, 2), (err) => {
          if (err) return reject(err);
          fs.rename(tmp, FILE, (err2) => (err2 ? reject(err2) : resolve()));
        });
      })
  );
  return writeChain;
}

module.exports = { read, write, DEFAULTS };
