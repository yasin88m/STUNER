/* STUNER Core — shared timezone, Jalali formatting, escaping, and asset loader. */
(function () {
  "use strict";

  const IRAN_TZ = "Asia/Tehran";
  const DAYS = ["شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه"];
  const ESC_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const assetPromises = new Map();

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, (ch) => ESC_MAP[ch]);
  }

  function fa(value) {
    return String(value == null ? "" : value).replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]);
  }

  function isoToday() {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: IRAN_TZ,
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).formatToParts(new Date());
    const get = (type) => parts.find((p) => p.type === type)?.value || "00";
    return `${get("year")}-${get("month")}-${get("day")}`;
  }

  function isoFromDate(date) {
    return [
      date.getUTCFullYear(),
      String(date.getUTCMonth() + 1).padStart(2, "0"),
      String(date.getUTCDate()).padStart(2, "0")
    ].join("-");
  }

  function dateObj(isoString) {
    const [y, m, d] = String(isoString || isoToday()).split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d, 12));
  }

  function isoAdd(daysDelta) {
    const d = dateObj(isoToday());
    d.setUTCDate(d.getUTCDate() + Number(daysDelta || 0));
    return isoFromDate(d);
  }

  function iranClock() {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: IRAN_TZ,
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23"
    }).formatToParts(new Date());
    const get = (type) => parts.find((p) => p.type === type)?.value || "00";
    return `${get("hour")}:${get("minute")}`;
  }

  function iranHour() {
    return Number(iranClock().slice(0, 2));
  }

  function iranWeekDay() {
    return dateObj(isoToday()).getUTCDay();
  }

  function normalTime(value, fallback = "") {
    const digits = String(value ?? "")
      .replace(/[۰-۹]/g, (c) => "۰۱۲۳۴۵۶۷۸۹".indexOf(c))
      .replace(/[٠-٩]/g, (c) => "٠١٢٣٤٥٦٧٨٩".indexOf(c))
      .trim();
    const match = digits.match(/^(\d{1,2})\s*[:٫.]\s*(\d{1,2})$/);
    if (!match) return fallback;
    const h = Number(match[1]);
    const mi = Number(match[2]);
    if (h < 0 || h > 23 || mi < 0 || mi > 59) return fallback;
    return `${String(h).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
  }

  function fmt(isoString, opt = { weekday: "short", day: "numeric", month: "long" }) {
    try {
      return new Intl.DateTimeFormat("fa-IR-u-ca-persian", { ...opt, timeZone: IRAN_TZ }).format(dateObj(isoString));
    } catch {
      return isoString || "بدون تاریخ";
    }
  }

  function uid() {
    return crypto.randomUUID
      ? crypto.randomUUID()
      : String(Date.now()) + Math.random().toString(16).slice(2);
  }

  function loadScript(src) {
    if (assetPromises.has(src)) return assetPromises.get(src);
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = resolve;
      script.onerror = () => {
        assetPromises.delete(src);
        reject(new Error("بارگذاری فایل ضروری ناموفق بود: " + src.split("/").pop()));
      };
      document.head.appendChild(script);
    });
    assetPromises.set(src, promise);
    return promise;
  }

  function loadStyle(href) {
    if (assetPromises.has(href)) return assetPromises.get(href);
    const promise = new Promise((resolve, reject) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.onload = resolve;
      link.onerror = () => {
        assetPromises.delete(href);
        reject(new Error("بارگذاری استایل ناموفق بود: " + href.split("/").pop()));
      };
      const glass = document.querySelector('link[href*="stuner-glass.css"]');
      if (glass && glass.parentNode) glass.parentNode.insertBefore(link, glass);
      else document.head.appendChild(link);
    });
    assetPromises.set(href, promise);
    return promise;
  }

  function loadAssets(scripts = [], styles = []) {
    const scriptChain = scripts.reduce((chain, src) => chain.then(() => loadScript(src)), Promise.resolve());
    return Promise.all([scriptChain, ...styles.map(loadStyle)]);
  }

  window.STUNER_CORE = {
    IRAN_TZ,
    DAYS,
    esc,
    fa,
    isoToday,
    isoFromDate,
    dateObj,
    isoAdd,
    iranClock,
    iranHour,
    iranWeekDay,
    normalTime,
    fmt,
    uid,
    loadScript,
    loadStyle,
    loadAssets
  };
})();
