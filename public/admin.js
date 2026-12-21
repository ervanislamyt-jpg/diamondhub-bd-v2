(function () {
  var $ = function (id) { return document.getElementById(id); };
  var bn = function (n) { return String(n).replace(/\d/g, function (d) { return "০১২৩৪৫৬৭৮৯"[d]; }); };
  var settings = null;

  function toast(msg) { var t = $("toast"); t.textContent = msg; t.hidden = false; setTimeout(function () { t.hidden = true; }, 4000); }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function api(url, opts) {
    opts = opts || {}; opts.headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {}); opts.credentials = "same-origin";
    return fetch(url, opts).then(function (r) { return r.json().then(function (d) { if (!r.ok) throw (d && d.error) || "সমস্যা হয়েছে"; return d; }); });
  }

  function showLoggedIn(v) {
    $("loginBox").hidden = v; $("panel").hidden = !v; $("logoutBtn").hidden = !v;
  }

  $("aGo").onclick = function () {
    api("/api/admin/login", { method: "POST", body: JSON.stringify({ username: $("au").value, password: $("ap").value }) })
      .then(function () { showLoggedIn(true); loadOrders(); loadSettings(); loadCodes(); })
      .catch(function (e) { $("ae").textContent = typeof e === "string" ? e : "লগইন ব্যর্থ হয়েছে।"; });
  };
  $("logoutBtn").onclick = function () { api("/api/admin/logout", { method: "POST" }).then(function () { showLoggedIn(false); }); };

  function loadOrders() {
    api("/api/admin/orders").then(function (r) {
      var tb = $("ot").querySelector("tbody"); tb.innerHTML = "";
      r.orders.forEach(function (o) {
        var tr = document.createElement("tr");
        var c1 = document.createElement("td");
        c1.appendChild(el("b", null, o.name + " – ৳" + bn(o.price)));
        c1.appendChild(document.createElement("br"));
        c1.appendChild(el("span", null, "#" + o.id + " · UID " + o.uid));
        var c2 = document.createElement("td"); c2.textContent = o.phone;
        var c3 = document.createElement("td"); c3.textContent = o.pay + " · " + o.trx;
        var c4 = document.createElement("td");
        var sel = document.createElement("select");
        ["pending", "confirmed", "cancelled"].forEach(function (s) {
          var opt = document.createElement("option"); opt.value = s;
          opt.textContent = s === "pending" ? "Pending" : s === "confirmed" ? "Confirmed" : "Cancelled";
          if (s === o.status) opt.selected = true;
          sel.appendChild(opt);
        });
        sel.onchange = function () {
          api("/api/admin/orders/" + o.id + "/status", { method: "POST", body: JSON.stringify({ status: sel.value }) })
            .then(function () { toast("অর্ডার #" + o.id + " আপডেট হয়েছে।"); })
            .catch(function () { toast("আপডেট করা যায়নি।"); });
        };
        c4.appendChild(sel);
        tr.appendChild(c1); tr.appendChild(c2); tr.appendChild(c3); tr.appendChild(c4);
        tb.appendChild(tr);
      });
    });
  }

  function fld(label, value, onInput, type) {
    var wrap = el("div"); wrap.appendChild(el("label", null, label));
    var i = document.createElement("input"); i.type = type || "text"; i.value = value || "";
    i.oninput = function () { onInput(i.value); };
    wrap.appendChild(i); return wrap;
  }

  function listEditor(title, arr, template, cols) {
    var wrap = el("div"); wrap.appendChild(el("h3", null, title));
    function draw() {
      wrap.querySelectorAll(".row,.row3,.mini").forEach(function (n) { if (n.parentNode === wrap) n.remove(); });
      arr.forEach(function (it, idx) {
        var row = el("div", cols.length > 2 ? "row3" : "row");
        cols.forEach(function (c) {
          var i = document.createElement("input");
          i.type = c.t; i.value = it[c.k] == null ? "" : it[c.k]; i.placeholder = c.ph;
          i.oninput = function () { it[c.k] = c.t === "number" ? (Number(i.value) || 0) : i.value; };
          row.appendChild(i);
        });
        var del = el("button", "mini", "মুছুন"); del.type = "button";
        del.onclick = function () { arr.splice(idx, 1); draw(); };
        row.appendChild(del);
        wrap.appendChild(row);
      });
      var add = el("button", "mini", "+ যোগ করুন"); add.type = "button";
      add.onclick = function () { arr.push(Object.assign({}, template)); draw(); };
      wrap.appendChild(add);
    }
    draw();
    return wrap;
  }

  function loadCodes() {
    api("/api/admin/codes").then(function (r) {
      var tb = $("ct").querySelector("tbody"); tb.innerHTML = "";
      r.codes.forEach(function (c) {
        var tr = document.createElement("tr");
        var c1 = document.createElement("td"); c1.textContent = c.code;
        var c2 = document.createElement("td"); c2.textContent = "৳" + bn(c.amount);
        var c3 = document.createElement("td");
        c3.textContent = c.used ? ("ব্যবহৃত — " + c.usedBy) : "অব্যবহৃত";
        tr.appendChild(c1); tr.appendChild(c2); tr.appendChild(c3);
        tb.appendChild(tr);
      });
    });
  }
  $("genCodeBtn").onclick = function () {
    var amt = Number($("codeAmount").value);
    $("e-gencode").textContent = "";
    if (!(amt > 0)) { $("e-gencode").textContent = "সঠিক পরিমাণ লিখুন।"; return; }
    api("/api/admin/codes", { method: "POST", body: JSON.stringify({ amount: amt }) })
      .then(function (r) {
        $("codeAmount").value = "";
        toast("নতুন কোড: " + r.code.code + " (৳" + bn(r.code.amount) + ")");
        loadCodes();
      })
      .catch(function () { $("e-gencode").textContent = "কোড তৈরি করা যায়নি।"; });
  };

  function loadSettings() {
    api("/api/settings").then(function (s) {
      settings = JSON.parse(JSON.stringify(s));
      var box = $("settingsCard"); box.innerHTML = "";
      box.appendChild(fld("শপের নাম", settings.shop, function (v) { settings.shop = v; }));
      box.appendChild(fld("নোটিশ (খালি রাখলে দেখাবে না)", settings.notice, function (v) { settings.notice = v; }));
      box.appendChild(fld("WhatsApp নম্বর (01… বা 880…)", settings.whatsapp, function (v) { settings.whatsapp = v; }, "tel"));
      box.appendChild(fld("Telegram লিংক (https://…)", settings.telegram, function (v) { settings.telegram = v; }));
      box.appendChild(listEditor("পেমেন্ট মাধ্যম", settings.pays, { name: "", number: "" }, [{ k: "name", t: "text", ph: "মাধ্যম (bKash)" }, { k: "number", t: "tel", ph: "নম্বর" }]));
      box.appendChild(listEditor("ডায়মন্ড প্যাকেজ", settings.diamonds, { name: "", price: 0 }, [{ k: "name", t: "text", ph: "নাম" }, { k: "price", t: "number", ph: "দাম ৳" }]));
      box.appendChild(listEditor("Weekly/Monthly অফার", settings.passes, { name: "", price: 0 }, [{ k: "name", t: "text", ph: "নাম" }, { k: "price", t: "number", ph: "দাম ৳" }]));
      box.appendChild(listEditor("⭐ স্পেশাল অফার", settings.specials, { name: "", price: 0, note: "" }, [{ k: "name", t: "text", ph: "নাম" }, { k: "price", t: "number", ph: "দাম ৳" }, { k: "note", t: "text", ph: "ছোট বিবরণ (ঐচ্ছিক)" }]));
      var save = el("button", "go", "সংরক্ষণ করুন");
      save.onclick = function () {
        api("/api/admin/settings", { method: "POST", body: JSON.stringify(settings) })
          .then(function () { toast("সংরক্ষণ হয়েছে।"); })
          .catch(function () { toast("সংরক্ষণ করা যায়নি।"); });
      };
      box.appendChild(save);
    });
  }

  api("/api/admin/me").then(function (r) {
    showLoggedIn(r.loggedIn);
    if (r.loggedIn) { loadOrders(); loadSettings(); loadCodes(); }
  });
})();
