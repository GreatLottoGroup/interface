// Mirror the on-screen amount format that <coinShow> produces, for E2E display assertions.
//
// coinShow renders an amount as `Number(value).toFixed(2)` and then inserts a thousands
// separator into the integer part (see src/app/launch/components/coinShow.jsx → groupThousands).
// Tests that assert the DISPLAYED text must therefore group too, else "10000000.00" won't be
// found in the rendered "10,000,000.00". Keep this in lockstep with coinShow's groupThousands.
import { formatUnits } from 'viem'

// Insert thousands separators into the integer part only (fractional part + sign preserved),
// exactly like coinShow.groupThousands. Non-numeric strings pass through untouched.
export function groupThousands(str) {
  const s = String(str)
  if (!/^-?\d+(\.\d+)?$/.test(s)) return s
  const neg = s.startsWith('-')
  const [intPart, decPart] = (neg ? s.slice(1) : s).split('.')
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return (neg ? '-' : '') + grouped + (decPart != null ? '.' + decPart : '')
}

// wei → the grouped, 2-dp string coinShow shows on screen (e.g. 10000000e18 → "10,000,000.00").
export function displayAmount(wei, decimals) {
  return groupThousands(Number(formatUnits(wei, decimals)).toFixed(2))
}
