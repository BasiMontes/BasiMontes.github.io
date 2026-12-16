/* Tema claro/oscuro y menú móvil de las páginas internas. Se carga en <head>, sin defer,
   para aplicar el tema guardado antes de pintar y evitar un destello de otro color. */
(function () {
  var root = document.documentElement;
  var saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  root.dataset.theme = saved === "dark" ? "dark" : "light";

  document.addEventListener("DOMContentLoaded", function () {
    var theme = document.getElementById("theme");
    if (theme) theme.addEventListener("click", function () {
      var next = root.dataset.theme === "dark" ? "light" : "dark";
      root.dataset.theme = next;
      try { localStorage.setItem("theme", next); } catch (e) {}
    });

    var header = document.querySelector("header");
    var button = document.getElementById("menu");
    if (!header || !button) return;
    function setMenu(open) {
      header.classList.toggle("open", open);
      button.setAttribute("aria-expanded", String(open));
      button.firstElementChild.textContent = open ? "✕" : "☰";
      button.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
    }
    button.addEventListener("click", function () { setMenu(!header.classList.contains("open")); });
    document.querySelectorAll("#site-nav a").forEach(function (a) { a.addEventListener("click", function () { setMenu(false); }); });
    document.addEventListener("click", function (e) { if (header.classList.contains("open") && !header.contains(e.target)) setMenu(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && header.classList.contains("open")) { setMenu(false); button.focus(); } });
    matchMedia("(min-width: 861px)").addEventListener("change", function (m) { if (m.matches) setMenu(false); });
  });
})();
