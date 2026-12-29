const themeStorageKey = "bloxrox.theme.v1";
const themeToggle = document.querySelector("[data-theme-toggle]");

try {
  if (localStorage.getItem(themeStorageKey) === "dark") document.documentElement.dataset.theme = "dark";
} catch (error) {
  console.error("Could not load the saved theme setting.", error);
}

if (themeToggle) {
  const updateThemeButton = () => {
    const dark = document.documentElement.dataset.theme === "dark";
    themeToggle.textContent = dark ? "☀ Light" : "☾ Dark";
    themeToggle.setAttribute("aria-pressed", String(dark));
    themeToggle.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  };
  updateThemeButton();
  themeToggle.addEventListener("click", () => {
    const dark = document.documentElement.dataset.theme !== "dark";
    if (dark) document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    try {
      localStorage.setItem(themeStorageKey, dark ? "dark" : "light");
    } catch (error) {
      console.error("Could not save the theme setting.", error);
    }
    updateThemeButton();
  });
}
