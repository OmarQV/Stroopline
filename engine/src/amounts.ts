/** Amounts are integers in stroops (1 unit = 10,000,000). Floating point is never used. */
const DECIMALS = 7

export function toStroops(amount: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,7}))?$/.exec(amount)
  if (!match) throw new Error(`Invalid Stellar amount: ${amount}`)
  return BigInt(match[1]! + (match[2] ?? '').padEnd(DECIMALS, '0'))
}

export function formatStroops(stroops: bigint): string {
  const sign = stroops < 0n ? '-' : ''
  const digits = (stroops < 0n ? -stroops : stroops).toString().padStart(DECIMALS + 1, '0')
  return `${sign}${digits.slice(0, -DECIMALS)}.${digits.slice(-DECIMALS)}`
}
