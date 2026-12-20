
// ---------- অ্যাডমিন: দোকানের সেটিংস বদলানো ----------
app.post("/api/admin/settings", authAdmin, async (req, res) => {
  try {
    const incoming = req.body || {};
    const data = db.read();

    data.settings = {
      ...data.settings,
      shop: String(incoming.shop || "").trim() || data.settings.shop,
      notice: String(incoming.notice || ""),
      whatsapp: String(incoming.whatsapp || "").trim()
    };

    await db.write(data);

    res.json({ ok: true, settings: data.settings });
  } catch (error) {
    console.error("Settings update error:", error);
    res.status(500).json({ error: "সেটিংস আপডেট করা যায়নি।" });
  }
});

// ---------- সার্ভার চালু ----------
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
