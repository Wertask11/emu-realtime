(() => {
  const base = "https://emu-realtime.onrender.com/api/schoolpark/effort/v1";
  // 会場でBridgeの担当者が読むQR。コードは # の後ろに置き、サーバーの記録に残らないようにする
  const BRIDGE =
    "https://schoolpark-bridge-fukuoka.hellrdfin.chatgpt.site/confirm";
  const names = {
    emu: "Emu forS",
    bridge: "SchoolPark Bridge",
    inquiry: "Emu Inquiry OS",
  };
  const types = {
    action: "行動記録",
    inquiry: "探究記録",
    assessment: "第三者評価",
    completion: "完走記録",
  };
  const codes = {
    quest_completed: "クエスト完走",
    participated: "活動に参加",
    tested: "試した",
    retried: "再挑戦",
    question: "問いを立てた",
    observed: "観察した",
    revised: "仮説を更新",
    reflected: "振り返った",
    teacher_checked: "先生が確認",
    partner_responded: "協力先から返答",
    program_completed: "プログラム完走",
  };
  const describe = (p) =>
    [
      names[p.source],
      types[p.kind],
      codes[p.code],
      "受信 " +
        new Date(p.receivedAt).toLocaleString("ja-JP", {
          timeZone: "Asia/Tokyo",
        }) +
        " JST",
    ].join(" ｜ ");
  async function api(path, body, auth = true) {
    const headers = auth
      ? await emuAuthHeaders(!!body)
      : { "Content-Type": "application/json" };
    const r = await fetch(base + path, {
      headers,
      cache: "no-store",
      redirect: "error",
      method: body ? "POST" : "GET",
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) throw Object.assign(Error("通信エラー"), { status: r.status });
    const v = await r.json();
    if (!v.ok) throw Error();
    return v;
  }
  const view = document.querySelector("#effort-check");
  if (view) {
    const token = location.hash.slice(1);
    if (!/^[\w-]{43}$/.test(token)) {
      view.textContent = "共有リンクを確認してください。";
      return;
    }
    api("/verify", { token }, false)
      .then((v) => {
        view.textContent =
          "署名と公開状態を確認しました。 " + describe(JSON.parse(v.receipt));
      })
      .catch(
        (e) =>
          (view.textContent =
            e.status === 404
              ? "公開停止、または無効なリンクです。"
              : "確認できませんでした。時間をおいて再度お試しください。"),
      );
    return;
  }
  const dialog = document.createElement("dialog");
  dialog.style.cssText =
    "background:#fffdf8;color:#153b33;width:min(90vw,560px);box-sizing:border-box;padding:24px;border:1px solid #a9bdb4;border-radius:18px;line-height:1.7;max-height:82vh;overflow:auto";
  document.body.append(dialog);
  function add(parent, tag, label = "") {
    const el = document.createElement(tag);
    el.textContent = label;
    parent.append(el);
    return el;
  }
  function field(p, value) {
    const f = add(p, "input");
    f.readOnly = true;
    f.value = value;
    f.style.width = "95%";
    f.onclick = () => f.select();
    f.select();
  }
  function choices(p, entries, label) {
    const s = add(p, "select");
    s.setAttribute("aria-label", label);
    s.style.cssText = "min-height:44px;color:#153b33;background:white";
    for (const [k, v] of entries) add(s, "option", v).value = k;
    return s;
  }
  let epoch = 0;
  dialog.onclose = () => {
    epoch++;
    dialog.replaceChildren();
  };
  function button(p, label, fn) {
    const b = add(p, "button", label);
    b.type = "button";
    b.style.cssText =
      "background:#076554;color:white;padding:10px 14px;margin:5px;border:0;border-radius:12px;min-height:44px;cursor:pointer";
    b.onclick = async () => {
      b.disabled = true;
      try {
        await fn();
      } catch {
        if (b.isConnected)
          add(p, "p", "処理を確認できません。閉じてもう一度開いてください。");
      } finally {
        b.disabled = false;
      }
    };
  }
  let qrLib;
  function loadQr() {
    if (window.qrcode) return Promise.resolve();
    return (qrLib ||= new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "/vendor/qrcode/qrcode-generator-1.4.4.js";
      s.onload = resolve;
      s.onerror = () => {
        qrLib = null;
        reject(Error());
      };
      document.head.append(s);
    }));
  }
  async function drawQr(parent, text) {
    const box = add(parent, "div");
    box.style.cssText = "width:min(72vw,280px);margin:12px auto;background:#fff";
    try {
      await loadQr();
      const q = window.qrcode(0, "M");
      q.addData(text);
      q.make();
      box.innerHTML = q.createSvgTag({ cellSize: 6, margin: 4, scalable: true });
      box.firstChild.style.cssText = "width:100%;height:auto;display:block";
      box.setAttribute("role", "img");
      box.setAttribute("aria-label", "受取コードのQR");
    } catch {
      box.remove();
      add(parent, "p", "QRを作れませんでした。下のコードを使ってください。");
    }
  }
  async function open() {
    const id = ++epoch;
    dialog.replaceChildren();
    dialog.showModal();
    button(dialog, "閉じる", () => dialog.close());
    add(dialog, "h2", "探究・活動の記録");
    const msg = add(dialog, "p", "読み込み中…");
    try {
      const { sources, types: allowed, linked = [] } = await api("/sources", null, false);
      const { records, certificates } = await api("/mine");
      if (id !== epoch) return;
      msg.textContent =
        "登録時は非公開です。共有すると、リンクを知る人がその1件を閲覧できます。表示は発行元・記録の種類・内容ラベル・受信時刻です。原文や氏名は含みません。共有期限は最長30日です。";
      if (linked.includes("inquiry")) {
        const a = add(dialog, "a", "Emu Inquiry OSを開く");
        a.href = "https://emu-inquiry-os.onrender.com/";
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.style.cssText =
          "display:inline-block;min-height:44px;line-height:44px;color:#076554";
        add(
          dialog,
          "p",
          "Inquiry OSの記録は、そちらの「記録と証明」で、送るものを自分で選びます。",
        );
      }
      if (sources.length) {
        add(dialog, "h3", "記録を受け取る");
        const source = choices(
            dialog,
            sources.map((k) => [k, names[k]]),
            "発行元",
          ),
          slot = add(dialog, "span"),
          out = add(dialog, "div");
        let kind;
        source.onchange = () => {
          slot.replaceChildren();
          out.replaceChildren();
          kind = choices(
            slot,
            Object.entries(types).filter(([k]) =>
              allowed[source.value].includes(k),
            ),
            "記録の種類",
          );
          kind.onchange = () => out.replaceChildren();
        };
        source.onchange();
        button(dialog, "受取コードを発行", async () => {
          const data = { source: source.value, kind: kind.value };
          out.replaceChildren();
          const r = await api("/grants", data);
          if (id !== epoch) return;
          out.replaceChildren();
          add(
            out,
            "p",
            names[data.source] +
              "・" +
              types[data.kind] +
              " 用。10分間、1回限り。" +
              (data.source === "bridge"
                ? ""
                : "自分の記録の受取欄にだけ入力してください。"),
          );
          if (data.source === "bridge") {
            add(
              out,
              "p",
              "会場の担当者にこのQRを見せてください。担当者が確かめたら、「一覧を更新」を押して、記録を受け取ります。",
            );
            const qr = add(out, "div");
            await drawQr(qr, BRIDGE + "#" + data.kind + "." + r.grant);
            if (id !== epoch) return;
          }
          field(out, r.grant);
        });
      }
      button(dialog, "一覧を更新", open);
      if (records.some((p) => p.pending))
        add(
          dialog,
          "p",
          "受取待ちは最長24時間です。自分の記録だけを受け取ってください。",
        );
      add(dialog, "h3", "受け取った記録（" + records.length + "件）");
      for (const p of records) {
        const row = add(dialog, "section");
        add(row, "hr");
        add(row, "p", describe(p));
        add(
          row,
          "small",
          p.retainUntil
            ? "保存期限（日本時間） " +
                new Date(p.retainUntil).toLocaleString("ja-JP", {
                  timeZone: "Asia/Tokyo",
                })
            : "自分で消すまで残ります",
        );
        button(row, p.pending ? "受け取らず削除" : "記録を削除", async () => {
          if (
            !confirm(
              "この1件をPassportから削除します。共有も停止します。元のサービスには記録が残ります。",
            )
          )
            return;
          await api("/records/" + p.id + "/delete", {});
          if (id === epoch) await open();
        });
        if (p.pending) {
          button(row, "自分の記録として受け取る", async () => {
            await api("/records/" + p.id + "/accept", {});
            if (id === epoch) await open();
          });
          continue;
        }
        const actions = add(row, "div"),
          result = add(row, "div");
        function render(shared) {
          actions.replaceChildren();
          result.replaceChildren();
          add(actions, "strong", shared ? "共有中" : "非公開");
          async function change(op) {
            for (const b of actions.querySelectorAll("button"))
              b.disabled = true;
            const r = await api("/records/" + p.id + "/" + op, {});
            render(!!r.token);
            if (r.token) {
              add(
                result,
                "p",
                "有効期限（日本時間）" +
                  new Date(r.shareUntil).toLocaleString("ja-JP", {
                    timeZone: "Asia/Tokyo",
                  }) +
                  "。再発行すると旧URLは無効になります。",
              );
              field(result, location.origin + "/effort.html#" + r.token);
            }
          }
          button(
            actions,
            shared ? "旧URLを無効にして再発行" : "共有URLを作る",
            () => change("share"),
          );
          if (shared) button(actions, "共有停止", () => change("stop"));
        }
        render(p.shared);
      }
      add(
        dialog,
        "p",
        "Emu forSの完走 " +
          certificates.length +
          "件は、Passportの完走欄から個別に共有できます。",
      );
    } catch {
      msg.textContent =
        "取得できません。ログインと接続を確認して再度お試しください。";
    }
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-effort-open]")) open();
  });

  window.bindEffortPassport = (parent) => {
    const b = parent.querySelector("[data-effort-open]");
    if (b)
      api("/sources", null, false)
        .then((v) => {
          b.hidden = false;
          const a = parent.querySelector("[data-inquiry-open]");
          if (a) a.hidden = !(v.linked || []).includes("inquiry");
        })
        .catch(() => {});
  };
  window.bindEffortPassport(document);
})();
