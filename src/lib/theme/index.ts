/** Public-site colour theme. Light is the default; dark is an opt-in stored in a cookie. */
export type SiteTheme = "light" | "dark";
export const THEME_COOKIE = "eksu-theme";
export const THEME_CLASS = "theme-dark";

export function parseTheme(value: string | undefined): SiteTheme {
  return value === "dark" ? "dark" : "light";
}

/**
 * Runs before the page paints: puts the saved theme on the shell, so the server
 * can send everyone the same (cacheable) page and nobody sees a flash.
 */
export const THEME_SCRIPT = `try{if(/(?:^|; )${THEME_COOKIE}=dark/.test(document.cookie))document.currentScript.parentElement.classList.add("${THEME_CLASS}")}catch(e){}`;
