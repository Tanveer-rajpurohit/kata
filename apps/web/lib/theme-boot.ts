// Plain module (no React) so the root server layout can inline the script.
export const STORAGE_KEY = "kata-theme";
export const DARK_QUERY = "(prefers-color-scheme: dark)";

/**
 * Inlined in <head> so the right theme is on <html> before first paint.
 * Keep it dependency-free: it runs before React loads.
 */
export const THEME_BOOT_SCRIPT = `(function(){try{var c=localStorage.getItem("${STORAGE_KEY}");var d=c==="dark"||(c!=="light"&&matchMedia("${DARK_QUERY}").matches);document.documentElement.classList.toggle("dark",d);}catch(e){}})();`;
