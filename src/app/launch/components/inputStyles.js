import { cn } from '@/lib/cn';

// 全站 input / select 统一样式基线。
// 视觉基准取自刮刮卡 issue 表单（不透明 bg-bg-overlay + rounded + font-mono），
// focus 态取自管理面板家族（focus-visible:ring-2 ring-accent-cyan）。
//
// 用法：base + 局部覆盖
//   <input className={cn(inputBase, 'w-full px-3 py-2')} />          // 默认（如 issue）
//   <input className={cn(inputBase, 'h-10 px-3 min-w-0')} />         // 固定高（如管理面板）
//   <input className={cn(inputBase, 'px-2 py-1.5 max-w-[160px]')} /> // 紧凑（如 AwardEditor）
// padding / 宽高 / max-w / flex 等尺寸类不进 base，由调用处按场景叠加。
export const inputBase = cn(
    'bg-bg-overlay border border-border-subtle rounded-md',
    'text-sm font-mono text-fg',
    'placeholder:text-fg-muted/50',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan',
);

// 常用预设：固定高 40px 的管理/渠道表单输入（base + h-10 px-3 min-w-0）。
export const inputField = cn(inputBase, 'h-10 px-3 min-w-0');

// <select> 统一样式基线。与 inputBase 同构，但不带 font-mono / placeholder
// （select 无占位文本、通常用常规字体）。尺寸/padding 交给局部覆盖。
//   <select className={cn(selectBase, 'px-2 py-1 text-xs')} />  // 紧凑（如排序下拉）
export const selectBase = cn(
    'bg-bg-overlay border border-border-subtle rounded-md text-fg',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan',
);

// 常用预设：固定高 40px 的标准 select（base + h-10 px-3 text-sm min-w-0）。
export const selectField = cn(selectBase, 'h-10 px-3 text-sm min-w-0');

// 复选框统一样式（与 input 同源维护，视觉参照 inputBase）。
// 关掉原生外观（appearance-none）后套 inputBase 的边框/背景/圆角/focus ring；
// checked 时填 accent-cyan 背景 + 自绘深色 ✓。
// 勾选标记的 SVG background-image 放在 globals.css 的 `.checkbox-base` 里
// （data-URI 走 Tailwind 任意值会被 css-loader 当模块路径解析而构建失败，
//  写在原生 CSS 里最稳）。这里只负责尺寸/边框/背景/focus 等可被 Tailwind 安全表达的部分。
// 用法：<input type="checkbox" className={checkboxBase} />
export const checkboxBase = cn(
    'checkbox-base',
    'h-4 w-4 shrink-0 appearance-none cursor-pointer',
    'bg-bg-overlay border border-border-subtle rounded',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan',
    'checked:bg-accent-cyan checked:border-accent-cyan',
);
