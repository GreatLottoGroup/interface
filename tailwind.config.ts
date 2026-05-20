import type { Config } from 'tailwindcss';

const config: Config = {
    content: [
        './src/app/**/*.{js,jsx,ts,tsx}',
        './src/components/**/*.{js,jsx,ts,tsx}',
    ],
    theme: {
        extend: {
            colors: {
                bg: {
                    base:     'var(--bg-base)',
                    elevated: 'var(--bg-elevated)',
                    overlay:  'var(--bg-overlay)',
                },
                border: {
                    subtle: 'var(--border-subtle)',
                    strong: 'var(--border-strong)',
                },
                fg: {
                    DEFAULT:   'var(--text-primary)',
                    secondary: 'var(--text-secondary)',
                    muted:     'var(--text-muted)',
                },
                accent: {
                    cyan:   'var(--accent-cyan)',
                    violet: 'var(--accent-violet)',
                    pink:   'var(--accent-pink)',
                },
                success: 'var(--success)',
                warning: 'var(--warning)',
                danger:  'var(--danger)',
            },
            borderRadius: {
                sm: 'var(--radius-sm)',
                md: 'var(--radius-md)',
                lg: 'var(--radius-lg)',
                xl: 'var(--radius-xl)',
            },
            boxShadow: {
                glowCyan:   'var(--shadow-glow-cyan)',
                glowViolet: 'var(--shadow-glow-violet)',
            },
            fontFamily: {
                sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
                mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
            },
            backgroundImage: {
                'ball-red':  'linear-gradient(135deg, var(--ball-red-from), var(--ball-red-to))',
                'ball-blue': 'linear-gradient(135deg, var(--ball-blue-from), var(--ball-blue-to))',
            },
        },
    },
    plugins: [require('tailwindcss-animate')],
};

export default config;
