/** The light/dark switch in the footer. The starting theme is set by the inline script in index.html. */

const themeBtn = document.getElementById("theme-toggle");

function isDark() {
  return document.documentElement.dataset.theme === "dark";
}

function updateThemeButton() {
  themeBtn.textContent = isDark() ? "Light mode" : "Dark mode";
}

themeBtn.addEventListener("click", () => {
  const theme = isDark() ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem("theme", theme); } catch { /* private mode: not remembered */ }
  updateThemeButton();
});

updateThemeButton();
