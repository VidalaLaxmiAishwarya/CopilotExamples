"use strict";

(() => {
  const key = "daily-water-theme";
  const preference = window.matchMedia("(prefers-color-scheme: dark)");
  let savedTheme = null;
  try {
    const stored = localStorage.getItem(key);
    if (stored === "dark" || stored === "light") savedTheme = stored;
  } catch (error) {
    console.error("Could not read the saved theme:", error);
  }

  function applyTheme() {
    const dark = savedTheme ? savedTheme === "dark" : preference.matches;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]').content = dark ? "#102a2e" : "#edf7f6";
    const button = document.getElementById("theme-toggle");
    if (button) button.setAttribute("aria-pressed", String(dark));
  }

  applyTheme();
  document.addEventListener("DOMContentLoaded", () => {
    const button = document.getElementById("theme-toggle");
    applyTheme();
    button.addEventListener("click", () => {
      savedTheme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
      applyTheme();
      try {
        localStorage.setItem(key, savedTheme);
      } catch (error) {
        console.error("Could not save the theme:", error);
      }
    });
  });
  preference.addEventListener("change", applyTheme);
  window.addEventListener("storage", (event) => {
    if (event.key === key || event.key === null) {
      savedTheme = event.newValue === "dark" || event.newValue === "light" ? event.newValue : null;
      applyTheme();
    }
  });
})();
