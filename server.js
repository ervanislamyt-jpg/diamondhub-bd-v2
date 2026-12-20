require("dotenv").config();
const express = require("express");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const path = require("path");
const crypto = require("crypto");
const db = require("./db");

const app = express();
const PORT = process.env.PORT || 3000;
const SECRET = process.env.JWT_SECRET || "insecure-dev-secret-change-me";
const ADMIN_USER = process.env.ADMIN_USER || "admin";
const ADMIN_PASS = process.env.ADMIN_PASS || "admin123";

app.use(express.json());
app.use(cookieParser());
app.use(express.static(path.join(__dirname, "public")));

// ---------- সাহায্যকারী ফাংশন ----------
function normalizePhone(p) {
  const d = String(p || "").replace(/\D/g, "");
  if (d.length === 11 && d.startsWith("01")) return "88" + d;
  if (d.length === 13 && d.startsWith("880")) return d;
  return null; // অবৈধ নম্বর
}
function signCustomer(phone) {
  return jwt.sign({ role: "customer", phone }, SECRET, { expiresIn: "180d" });
}
function signAdmin() {
  return jwt.sign({ role: "admin" }, SECRET, { expiresIn: "12h" });
}
function authCustomer(req, res, next) {
  const t = req.cookies.dh_token;
  if (!t) return res.status(401).json({ error: "login_required" });
  try {
    const p = jwt.verify(t, SECRET);
    if (p.role !== "customer") throw new Error("bad role");
    req.phone = p.phone;
    next();
  } catch (e) {
    res.status(401).json({ error: "login_required" });
  }
}
function authAdmin(req, res, next) {
  const t = req.cookies.dh_admin;
  if (!t) return res.status(401).json({ error: "admin_login_required" });
  try {
    const p = jwt.verify(t, SECRET);
    if (p.role !== "admin") throw new Error("bad role");
    next();
  } catch (e) {
    res.status(401).json({ error: "admin_login_required" });
  }
}
function publicSettings(s) {
  // গ্রাহককে পেমেন্ট নম্বর দেখানো দরকার, কিন্তু ভবিষ্যতে এখানেই ফিল্টার করা সহজ থাকবে
  return s;
}

// ---------- গ্রাহক: লগইন/সাইনআপ একসাথে ----------
// একই নম্বরে প্রথমবার এলে নতুন একাউন্ট হয়ে যায় (PIN সেট করে), পরে একই PIN দিয়ে ঢুকতে হয়।
app.post("/api/auth/login", async (req, res) => {
  const phone = normalizePhone(req.body.phone);
  const pin = String(req.body.pin || "");
  if (!phone) return res.status(400).json({ error: "নম্বরটি সঠিক নয়। ০১XXXXXXXXX ফরম্যাটে দিন।" });
  if (!/^\d{4,6}$/.test(pin)) return res.status(400).json({ error: "PIN ৪ থেকে ৬ সংখ্যার হতে হবে।" });

  const data = db.read();
  let user = data.users.find((u) => u.phone === phone);
  if (!user) {
    const pinHash = await bcrypt.hash(pin, 10);
    user = { phone, pinHash, createdAt: new Date().toISOString(), walletBalance: 0 };
    data.users.push(user);
    await db.write(data);
  } else {
    const ok = await bcrypt.compare(pin, user.pinHash);
    if (!ok) return res.status(401).json({ error: "PIN মিলছে না।" });
  }
  res.cookie("dh_token", signCustomer(phone), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 180 * 24 * 3600 * 1000
  });
  res.json({ ok: true, phone });
});

app.post("/api/auth/logout", (req, res) => {
  res.clearCookie("dh_token");
  res.json({ ok: true });
});

app.get("/api/auth/me", (req, res) => {
  const t = req.cookies.dh_token;
  if (!t) return res.json({ loggedIn: false });
  try {
    const p = jwt.verify(t, SECRET);
    res.json({ loggedIn: true, phone: p.phone });
  } catch (e) {
    res.json({ loggedIn: false });
  }
});

// ---------- গ্রাহক: ওয়ালেট ----------
function findUser(data, phone) {
  return data.users.find((u) => u.phone === phone);
}
app.get("/api/wallet/me", authCustomer, (req, res) => {
  const data = db.read();
  const u = findUser(data, req.phone);
  res.json({ balance: u ? u.walletBalance || 0 : 0 });
});
app.post("/api/wallet/redeem", authCustomer, async (req, res) => {
  const code = String(req.body.code || "").trim().toUpperCase();
  if (!code) return res.status(400).json({ error: "কোড লিখুন।" });
  const data = db.read();
  const c = data.codes.find((x) => x.code === code);
  if (!c) return res.status(404).json({ error: "এই কোডটি সঠিক নয়।" });
  if (c.used) return res.status(409).json({ error: "এই কোডটি আগেই ব্যবহার হয়ে গেছে।" });
  const u = findUser(data, req.phone);
  if (!u) return res.status(401).json({ error: "login_required" });
  u.walletBalance = (u.walletBalance || 0) + c.amount;
  c.used = true;
  c.usedBy = req.phone;
  c.usedAt = new Date().toISOString();
  await db.write(data);
  res.json({ ok: true, balance: u.walletBalance, amount: c.amount });
});

// ---------- গ্রাহক: দোকানের তথ্য ----------
app.get("/api/settings", (req, res) => {
  const data = db.read();
  res.json(publicSettings(data.settings));
});

// ---------- গ্রাহক: অর্ডার ----------
app.post("/api/orders", authCustomer, async (req, res) => {
  const { kind, name, price, uid, pay, trx } = req.body;
  if (!name || !(price > 0)) return res.status(400).json({ error: "প্যাকেজ সঠিক নয়।" });
  if (!/^\d{8,12}$/.test(String(uid || ""))) return res.status(400).json({ error: "UID ৮–১২ সংখ্যার হতে হবে।" });

  const data = db.read();
  const payingByWallet = pay === "wallet";
  let trxClean = "";
  let u = null;

  if (payingByWallet) {
    u = findUser(data, req.phone);
    if (!u || (u.walletBalance || 0) < Number(price)) {
      return res.status(402).json({ error: "ওয়ালেটে যথেষ্ট ব্যালেন্স নেই।" });
    }
  } else {
    trxClean = String(trx || "").trim().toUpperCase();
    if (!/^[A-Z0-9]{6,14}$/.test(trxClean)) return res.status(400).json({ error: "TrxID সঠিকভাবে দিন (৬–১৪ অক্ষর/সংখ্যা)।" });
    if (data.orders.some((o) => o.trx === trxClean)) {
      return res.status(409).json({ error: "এই TrxID দিয়ে আগেই একটি অর্ডার আছে।" });
    }
  }

  const order = {
    id: crypto.randomBytes(4).toString("hex").toUpperCase(),
    phone: req.phone,
    kind: kind || "other",
    name,
    price: Number(price),
    uid: String(uid),
    pay: payingByWallet ? "ওয়ালেট" : (pay || ""),
    trx: payingByWallet ? "WALLET" : trxClean,
    status: "pending", // pending -> confirmed | cancelled
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  if (payingByWallet) u.walletBalance -= Number(price);
  data.orders.unshift(order);
  await db.write(data);
  res.json({ ok: true, order, walletBalance: u ? u.walletBalance : undefined });
});

app.get("/api/orders/mine", authCustomer, (req, res) => {
  const data = db.read();
  const mine = data.orders.filter((o) => o.phone === req.phone);
  res.json({ orders: mine });
});

// ---------- অ্যাডমিন: লগইন ----------
app.post("/api/admin/login", (req, res) => {
  const { username, password } = req.body;
  if (username === ADMIN_USER && password === ADMIN_PASS) {
    res.cookie("dh_admin", signAdmin(), {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 12 * 3600 * 1000
    });
    return res.json({ ok: true });
  }
  res.status(401).json({ error: "ইউজারনেম বা পাসওয়ার্ড ভুল।" });
});
app.post("/api/admin/logout", (req, res) => {
  res.clearCookie("dh_admin");
  res.json({ ok: true });
});
app.get("/api/admin/me", (req, res) => {
  const t = req.cookies.dh_admin;
  if (!t) return res.json({ loggedIn: false });
  try {
    jwt.verify(t, SECRET);
    res.json({ loggedIn: true });
  } catch (e) {
    res.json({ loggedIn: false });
  }
});

// ---------- অ্যাডমিন: অর্ডার দেখা ও স্ট্যাটাস বদলানো ----------
app.get("/api/admin/orders", authAdmin, (req, res) => {
  const data = db.read();
  res.json({ orders: data.orders });
});
app.post("/api/admin/orders/:id/status", authAdmin, async (req, res) => {
  const { status } = req.body;
  if (!["pending", "confirmed", "cancelled"].includes(status)) {
    return res.status(400).json({ error: "স্ট্যাটাস সঠিক নয়।" });
  }
  const data = db.read();
  const o = data.orders.find((x) => x.id === req.params.id);
  if (!o) return res.status(404).json({ error: "অর্ডার পাওয়া যায়নি।" });
  o.status = status;
  o.updatedAt = new Date().toISOString();
  await db.write(data);
  res.json({ ok: true, order: o });
});

// ---------- অ্যাডমিন: ওয়ালেট কোড ----------
app.get("/api/admin/codes", authAdmin, (req, res) => {
  const data = db.read();
  res.json({ codes: data.codes });
});
app.post("/api/admin/codes", authAdmin, async (req, res) => {
  const amount = Number(req.body.amount);
  if (!(amount > 0)) return res.status(400).json({ error: "টাকার পরিমাণ সঠিক নয়।" });
  const data = db.read();
  const code = "DH" + crypto.randomBytes(4).toString("hex").toUpperCase();
  const entry = { code, amount, used: false, usedBy: null, usedAt: null, createdAt: new Date().toISOString() };
  data.codes.unshift(entry);
  await db.write(data);
  res.json({ ok: true, code: entry });
});

// ---------- অ্যাডমিন: দোকানের সেটিংস বদলানো ----------
app.post("/api/admin/settings", authAdmin, async (req, res) => {
  const incoming = req.body || {};
  const data = db.read();
  data.settings = {
    shop: String(incoming.shop || "").trim() || data.settings.shop,
    notice: String(incoming.notice || ""),
    whatsapp: String(incoming.whatsapp || "").replace(/\D/g, ""),
    telegram: String(incoming.telegram || ""),
    pays: Array.isArray(incoming.pays) ? incoming.pays.filter((p) => p.name && p.number) : data.settings.pays,
    diamonds: Array.isArray(incoming.diamonds) ? incoming.diamonds.filter((d) => d.name && d.price > 0) : data.settings.diamonds,
    passes: Array.isArray(incoming.passes) ? incoming.passes.filter((d) => d.name && d.price > 0) : data.settings.passes,
    specials: Array.isArray(incoming.specials) ? incoming.specials.filter((d) => d.name && d.price > 0) : data.settings.specials
  };
  await db.write(data);
  res.json({ ok: true, settings: data.settings });
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log("DiamondHub BD সার্ভার চলছে: http://localhost:" + PORT);
  console.log("অ্যাডমিন প্যানেল: http://localhost:" + PORT + "/admin.html");
});: String(incoming.whatsapp || "").trim()
};

await db.write(data);
res.json({ ok: true, settings: data.settings });

});

// ---------- সার্ভার চালু ----------
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
