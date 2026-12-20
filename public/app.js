(function () {
  var $ = function (id) { return document.getElementById(id); };
  var bn = function (n) { return String(n).replace(/\d/g, function (d) { return "০১২৩৪৫৬৭৮৯"[d]; }); };
  var state = { settings: null, sel: null, pay: 0, useWallet: false, loggedIn: false, phone: null, pendingSubmit: false, balance: 0, orders: [] };

  function toast(msg) {
    var t = $("toast"); t.textContent = msg; t.hidden = false;
    setTimeout(function () { t.hidden = true; }, 4000);
  }

  function api(url, opts) {
    opts = opts || {};
    opts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
    opts.credentials = "same-origin";
    return fetch(url, opts).then(function (r) {
      return r.json().then(function (data) {
        if (!r.ok) throw (data && data.error) || "কিছু একটা সমস্যা হয়েছে।";
        return data;
      });
    });
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function renderPacks(container, list, isSpecial) {
    container.innerHTML = "";
    list.forEach(function (it) {
      var b = el("button", "pack" + (isSpecial ? " special" : ""));
      b.type = "button"; b.setAttribute("aria-pressed", "false");
      b.appendChild(el("span", "n", it.name));
      if (it.note) b.appendChild(el("span", "d", it.note));
      b.appendChild(el("span", "p", "৳" + bn(it.price)));
      b.onclick = function () {
        document.querySelectorAll(".pack").forEach(function (x) { x.setAttribute("aria-pressed", "false"); });
        b.setAttribute("aria-pressed", "true");
        state.sel = { kind: isSpecial ? "special" : (container.id === "dia" ? "diamond" : "pass"), name: it.name, price: it.price };
        $("sel").textContent = it.name;
        $("tot").textContent = "৳" + bn(it.price);
        $("e-pack").textContent = "";
      };
      container.appendChild(b);
    });
  }

  function renderPays() {
    var box = $("pays"); box.innerHTML = "";
    var pays = state.settings.pays || [];
    if (state.pay >= pays.length) state.pay = 0;
    pays.forEach(function (p, i) {
      var b = el("button", "pay", p.name); b.type = "button";
      b.setAttribute("aria-pressed", String(!state.useWallet && i === state.pay));
      b.onclick = function () { state.useWallet = false; state.pay = i; renderPays(); };
      box.appendChild(b);
    });
    if (state.loggedIn && state.balance > 0) {
      var wb = el("button", "pay", "ওয়ালেট (৳" + bn(state.balance) + ")"); wb.type = "button";
      wb.setAttribute("aria-pressed", String(state.useWallet));
      wb.onclick = function () { state.useWallet = true; renderPays(); };
      box.appendChild(wb);
    }
    if (state.useWallet) {
      $("instr").textContent = "অর্ডার জমা দিলেই ৳" + bn(state.sel ? state.sel.price : 0) + " আপনার ওয়ালেট থেকে কেটে নেওয়া হবে। TrxID লাগবে না।";
      $("trx").closest("div").hidden = true;
    } else {
      var p = pays[state.pay];
      $("instr").textContent = p ? (p.name + " নম্বরে Send Money করুন: " + p.number + "। পাঠানোর পর TrxID নিচে দিন।") : "পেমেন্ট মাধ্যম এখনো যোগ করা হয়নি।";
      $("trx").closest("div").hidden = false;
    }
  }

  function applySettings(s) {
    state.settings = s;
    document.title = s.shop + " – টপ আপ";
    $("bn").textContent = s.shop;
    var n = $("notice"); n.textContent = s.notice || ""; n.hidden = !s.notice;
    var sh = $("special-h"), sp = $("special");
    if (s.specials && s.specials.length) { sh.hidden = false; renderPacks(sp, s.specials, true); }
    else { sh.hidden = true; sp.innerHTML = ""; }
    renderPacks($("dia"), s.diamonds || [], false);
    renderPacks($("pass"), s.passes || [], false);
    renderPays();
    var w = $("wa");
    if (s.whatsapp) { w.hidden = false; w.href = "https://wa.me/" + s.whatsapp; w.textContent = "WhatsApp হেল্পলাইন: +" + s.whatsapp; }
    else w.hidden = true;
    var t = $("tg");
    if (/^https:\/\//.test(s.telegram || "")) { t.hidden = false; t.href = s.telegram; }
    else t.hidden = true;
  }

  function statusLabel(s) {
    return s === "confirmed" ? "✅ Completed" : s === "cancelled" ? "❌ Cancelled" : "⏳ In Progress";
  }
  function fmtDate(iso) {
    try {
      var d = new Date(iso);
      var dd = String(d.getDate()).padStart(2, "0"), mm = String(d.getMonth() + 1).padStart(2, "0"), yy = d.getFullYear();
      var h = d.getHours(), m = String(d.getMinutes()).padStart(2, "0"), ap = h >= 12 ? "PM" : "AM";
      h = h % 12; if (h === 0) h = 12;
      return { date: dd + "-" + mm + "-" + yy, time: h + ":" + m + " " + ap };
    } catch (e) { return { date: "-", time: "" }; }
  }
  function orow(label, value) {
    var r = el("div", "orow"); r.appendChild(el("span", null, label)); r.appendChild(el("b", null, value)); return r;
  }

  function renderOrders(list) {
    var ol = $("ol"); ol.innerHTML = "";
    $("loginHint").hidden = state.loggedIn;
    if (!state.loggedIn) return;
    if (!list.length) { ol.appendChild(el("div", "empty", "এখনো কোনো অর্ডার নেই।")); return; }
    list.forEach(function (o) {
      var card = el("div", "ocard");
      var head = el("div", "ohead");
      head.appendChild(el("span", "oid", "Order #" + o.id));
      head.appendChild(el("span", "badge " + o.status, statusLabel(o.status)));
      card.appendChild(head);

      var dates = el("div", "odates");
      var cd = fmtDate(o.createdAt), ud = fmtDate(o.updatedAt || o.createdAt);
      var d1 = el("div"); d1.appendChild(el("span", null, "Order Date")); d1.appendChild(el("b", null, cd.date + " " + cd.time));
      var d2 = el("div"); d2.appendChild(el("span", null, "Updated")); d2.appendChild(el("b", null, ud.date + " " + ud.time));
      dates.appendChild(d1); dates.appendChild(d2);
      card.appendChild(dates);

      card.appendChild(orow("Package", o.name));
      card.appendChild(orow("Total Price", "৳" + bn(o.price)));
      card.appendChild(orow("Player ID", o.uid));
      ol.appendChild(card);
    });
  }

  var RANKS = [
    { min: 0, name: "Bronze", cls: "bronze" },
    { min: 1000, name: "Silver", cls: "silver" },
    { min: 5000, name: "Gold", cls: "gold" },
    { min: 15000, name: "Platinum", cls: "platinum" }
  ];
  function rankFor(totalSpend) {
    var r = RANKS[0];
    RANKS.forEach(function (x) { if (totalSpend >= x.min) r = x; });
    return r;
  }
  function renderRank() {
    var chip = $("rankChip");
    if (!state.loggedIn) { chip.hidden = true; return; }
    var spend = state.orders.filter(function (o) { return o.status === "confirmed"; })
      .reduce(function (s, o) { return s + o.price; }, 0);
    var r = rankFor(spend);
    chip.hidden = false; chip.className = "chip rank " + r.cls;
    chip.textContent = "🏅 " + r.name;
  }
  function renderWalletChip() {
    var chip = $("walletChip");
    chip.hidden = !state.loggedIn;
    if (state.loggedIn) chip.textContent = "💰 ৳" + bn(state.balance);
  }

  function loadMine() {
    if (!state.loggedIn) { state.orders = []; renderOrders([]); renderRank(); return; }
    api("/api/orders/mine").then(function (r) { state.orders = r.orders; renderOrders(r.orders); renderRank(); }).catch(function () {});
  }
  function loadWallet() {
    if (!state.loggedIn) { state.balance = 0; renderWalletChip(); if (state.settings) renderPays(); return; }
    api("/api/wallet/me").then(function (r) {
      state.balance = r.balance; renderWalletChip();
      if (state.settings) renderPays();
    }).catch(function () {});
  }

  function refreshMe() {
    return api("/api/auth/me").then(function (r) {
      state.loggedIn = r.loggedIn; state.phone = r.phone || null;
      $("logoutBtn").hidden = !r.loggedIn;
      $("codesBtn").hidden = !r.loggedIn;
      var who = $("who"); who.hidden = !r.loggedIn;
      if (r.loggedIn) who.textContent = "📱 " + r.phone;
      loadMine(); loadWallet();
    });
  }

  // ---------- লগইন মোডাল ----------
  function openLogin() {
    $("e-lp").textContent = ""; $("e-lpin").textContent = "";
    $("lp").value = ""; $("lpin").value = "";
    $("loginModal").hidden = false;
  }
  $("loginCancel").onclick = function () { $("loginModal").hidden = true; state.pendingSubmit = false; };
  $("loginGo").onclick = function () {
    var phone = $("lp").value.trim(), pin = $("lpin").value.trim();
    $("e-lp").textContent = ""; $("e-lpin").textContent = "";
    if (!/^(01\d{9}|8801\d
