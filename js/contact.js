/* "Send me a message" pop-up form.
   Opens a <dialog> with name, email, subject and message. On Submit it validates the fields, then:
   - if the form has data-endpoint (FormSubmit's AJAX URL, https://formsubmit.co/ajax/<email>),
     it POSTs the fields there as JSON and shows a thank-you;
   - otherwise it opens the visitor's email app with the message filled in, addressed to data-to.
   A hidden honeypot field (_gotcha) quietly drops bot submissions. */
(() => {
  "use strict";

  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  const CLOSE_AFTER_SUCCESS_MS = 2600;
  const MESSAGES = {
    name: "Please tell me your name.",
    email: "Please enter a valid email so I can reply.",
    subject: "Please add a subject.",
    message: "Please write a short message.",
  };

  function fieldError(form, name) {
    const el = form.elements[name];
    const value = el.value.trim();
    if (!value) return MESSAGES[name];
    if (name === "email" && !EMAIL_RE.test(value)) return MESSAGES.email;
    return "";
  }

  function showError(form, name, msg) {
    const el = form.elements[name];
    const wrap = el.closest(".field");
    wrap.classList.toggle("is-invalid", Boolean(msg));
    el.setAttribute("aria-invalid", msg ? "true" : "false");
    wrap.querySelector(".field__err").textContent = msg;
  }

  function validate(form) {
    let firstBad = null;
    Object.keys(MESSAGES).forEach((name) => {
      const msg = fieldError(form, name);
      showError(form, name, msg);
      if (msg && !firstBad) firstBad = form.elements[name];
    });
    if (firstBad) firstBad.focus();
    return !firstBad;
  }

  function readFields(form) {
    const get = (n) => form.elements[n].value.trim();
    return { name: get("name"), email: get("email"), subject: get("subject"), message: get("message") };
  }

  function setStatus(statusEl, text, kind) {
    statusEl.textContent = text;
    statusEl.classList.toggle("is-ok", kind === "ok");
    statusEl.classList.toggle("is-err", kind === "err");
  }

  // FormSubmit's AJAX API: "email" becomes the reply-to, "_subject" the email's subject line.
  // It answers 200 with { success: "false" } when something is wrong (e.g. the form is not activated yet).
  async function sendToEndpoint(endpoint, data) {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        name: data.name,
        email: data.email,
        subject: data.subject,
        message: data.message,
        _subject: `Portfolio message: ${data.subject}`,
        _template: "table",
        _captcha: "false",
      }),
    });
    if (!res.ok) throw new Error(`Form service answered ${res.status}`);
    const body = await res.json().catch(() => ({}));
    if (String(body.success) === "false") throw new Error(`Form service refused: ${body.message || "no reason given"}`);
  }

  function openMailApp(to, data) {
    const body = `${data.message}\n\n— ${data.name} <${data.email}>`;
    window.location.href = `mailto:${to}?subject=${encodeURIComponent(data.subject)}&body=${encodeURIComponent(body)}`;
  }

  function start() {
    const dialog = document.getElementById("mail-form");
    const form = dialog && dialog.querySelector("[data-mail-form]");
    if (!dialog || !form || typeof dialog.showModal !== "function") return;   // old browser: no pop-up
    const statusEl = form.querySelector("[data-form-status]");
    const submit = form.querySelector('[type="submit"]');
    let opener = null;

    const open = (e) => {
      opener = e.currentTarget;
      setStatus(statusEl, "", "");
      dialog.showModal();
      form.elements.name.focus();
    };
    const close = () => dialog.close();

    document.querySelectorAll("[data-open-form]").forEach((b) => b.addEventListener("click", open));
    dialog.querySelectorAll("[data-close-form]").forEach((b) => b.addEventListener("click", close));
    dialog.addEventListener("click", (e) => { if (e.target === dialog) close(); });   // click on the backdrop
    dialog.addEventListener("close", () => { if (opener) opener.focus(); });

    // re-check a field as soon as the visitor fixes it
    Object.keys(MESSAGES).forEach((name) => {
      form.elements[name].addEventListener("input", () => {
        if (form.elements[name].closest(".field").classList.contains("is-invalid")) showError(form, name, fieldError(form, name));
      });
    });

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (form.elements._gotcha.value) { close(); return; }   // bot filled the hidden field
      if (!validate(form)) { setStatus(statusEl, "Check the highlighted fields.", "err"); return; }
      const data = readFields(form);
      const endpoint = form.dataset.endpoint.trim();

      if (!endpoint) {
        openMailApp(form.dataset.to, data);
        setStatus(statusEl, "Your email app should open with the message ready. Just hit send there.", "ok");
        return;
      }

      submit.disabled = true;
      setStatus(statusEl, "Sending…", "");
      try {
        await sendToEndpoint(endpoint, data);
        setStatus(statusEl, `Thanks, ${data.name.split(" ")[0]}! Your message is on its way.`, "ok");
        form.reset();
        setTimeout(close, CLOSE_AFTER_SUCCESS_MS);
      } catch (err) {
        console.error("contact form:", err);   // eslint-disable-line no-console
        setStatus(statusEl, `Sorry, that didn't send. Please try again, or email me at ${form.dataset.to}.`, "err");
      } finally {
        submit.disabled = false;
      }
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
