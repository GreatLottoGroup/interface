// dark.js
//
// Dark mode is locked to ON during the UI redesign (Stage 1).
// `toggleDarkMode` is a no-op so existing consumers (Setting panel, Header, etc.)
// keep compiling. The Setting toggle is removed during Stage 2 along with
// dark.js itself in Stage 5 cleanup.

export function useDark() {
    return {
        isDark: true,
        toggleDarkMode: () => {},
    };
}
