/* Tema, idioma y menú móvil de las páginas internas. Se carga en <head>, sin defer,
   para fijar tema e idioma antes de pintar y evitar un destello del otro.
   El HTML está en español; cada elemento con data-en lleva su traducción. */
(function () {
  var root = document.documentElement;
  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function write(key, value) { try { localStorage.setItem(key, value); } catch (e) {} }

  root.dataset.theme = read("theme") === "dark" ? "dark" : "light";
  var stored = read("lang");
  var lang = stored === "en" || stored === "es" ? stored : ((navigator.language || "es").indexOf("en") === 0 ? "en" : "es");
  root.lang = lang;

  var listeners = [];
  window.siteLang = {
    get: function () { return lang; },
    onChange: function (fn) { listeners.push(fn); },
  };

  var MENU = { es: { open: "Abrir menú", close: "Cerrar menú" }, en: { open: "Open menu", close: "Close menu" } };

  function translate() {
    root.lang = lang;
    document.querySelectorAll("[data-en]").forEach(function (el) {
      var plain = el.tagName === "TITLE";
      if (el.dataset.es === undefined) el.dataset.es = plain ? el.textContent : el.innerHTML;
      var value = lang === "en" ? el.dataset.en : el.dataset.es;
      if (plain) el.textContent = value; else el.innerHTML = value;
    });
    document.querySelectorAll("[data-en-aria]").forEach(function (el) {
      if (el.dataset.esAria === undefined) el.dataset.esAria = el.getAttribute("aria-label");
      el.setAttribute("aria-label", lang === "en" ? el.dataset.enAria : el.dataset.esAria);
    });
    document.querySelectorAll("[data-en-content]").forEach(function (el) {
      if (el.dataset.esContent === undefined) el.dataset.esContent = el.getAttribute("content");
      el.setAttribute("content", lang === "en" ? el.dataset.enContent : el.dataset.esContent);
    });
  }

  document.addEventListener("DOMContentLoaded", function () {
    var header = document.querySelector("header");
    var button = document.getElementById("menu");
    function setMenu(open) {
      header.classList.toggle("open", open);
      button.setAttribute("aria-expanded", String(open));
      button.firstElementChild.textContent = open ? "✕" : "☰";
      button.setAttribute("aria-label", MENU[lang][open ? "close" : "open"]);
    }

    translate();
    if (button) button.setAttribute("aria-label", MENU[lang].open);

    var theme = document.getElementById("theme");
    if (theme) theme.addEventListener("click", function () {
      var next = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      write("theme", next);
    });

    var picker = document.getElementById("lang");
    if (picker) picker.addEventListener("click", function () {
      lang = lang === "es" ? "en" : "es";
      write("lang", lang);
      translate();
      if (button) setMenu(header.classList.contains("open"));
      listeners.forEach(function (fn) { fn(lang); });
    });

    if (!header || !button) return;
    button.addEventListener("click", function () { setMenu(!header.classList.contains("open")); });
    document.querySelectorAll("#site-nav a").forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
    document.addEventListener("click", function (e) { if (header.classList.contains("open") && !header.contains(e.target)) setMenu(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && header.classList.contains("open")) { setMenu(false); button.focus(); } });
    matchMedia("(min-width: 861px)").addEventListener("change", function (m) { if (m.matches) setMenu(false); });
  });
})();
