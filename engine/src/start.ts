import { CLAIMABLE, readMovements } from './movements.ts'
import type { AccountHistory } from './source.ts'
import { TraceError, type TraceInput } from './trace.ts'

/** Every transaction hash in a text, so that explorer links work too. */
export const hashesIn = (text: string): string[] => [...new Set(text.toLowerCase().match(/(?<![0-9a-f])[0-9a-f]{64}(?![0-9a-f])/g) ?? [])]

/** Turns the transactions of a theft into the question that starts a case: who lost money, who got it, and since when. */
export async function theftIn(source: { transaction(hash: string): Promise<AccountHistory | null> }, hashes: string[]): Promise<TraceInput> {
  if (hashes.length === 0) throw new TraceError('No transaction to start from')
  const victims = new Set<string>(), receivers = new Set<string>()
  let since = Infinity

  for (const hash of hashes) {
    const found = await source.transaction(hash)
    const transaction = found?.transactions[0]
    if (!found || !transaction) throw new TraceError(`Transaction ${hash} is not on this network`)
    if (!transaction.successful) throw new TraceError(`Transaction ${hash} failed, so it moved nothing`)
    since = Math.min(since, Date.parse(transaction.created_at))

    const author: string = transaction.source_account
    // Every contract counts as a possible victim here, so that nothing it paid is read as a trade.
    const contracts = found.operations.flatMap((op) => (op.asset_balance_changes ?? []).flatMap(({ from, to }: { from?: string; to?: string }) => [from ?? '', to ?? '']))
    const transfers = readMovements(author, found, contracts.filter((address) => address.startsWith('C'))).movements
      .filter(({ from, to }) => from !== CLAIMABLE && to !== null && to !== from)
    // Whoever exploits a contract pays themself. With a stolen key, the victim is the author and someone else is paid.
    const toAuthor = transfers.filter(({ to }) => to === author)
    for (const { to } of toAuthor.length ? toAuthor : transfers) receivers.add(to!)
    // A loan that was paid back within the transaction took nothing from the lender.
    const net = new Map<string, bigint>()
    const count = (address: string, asset: string, stroops: bigint) => net.set(`${address}|${asset}`, (net.get(`${address}|${asset}`) ?? 0n) + stroops)
    for (const { from, to, sent, received } of transfers) {
      if (receivers.has(to!)) count(from, sent.asset, sent.stroops)
      if (receivers.has(from)) count(to!, received.asset, -received.stroops)
    }
    for (const [key, stroops] of net) if (stroops > 0n) victims.add(key.split('|')[0]!)
  }

  for (const receiver of receivers) victims.delete(receiver)
  const [receiver, ...others] = receivers
  if (!receiver || victims.size === 0) throw new TraceError('Nobody received money in these transactions')
  if (others.length > 0) throw new TraceError(`These transactions paid ${receivers.size} accounts (${[...receivers].join(', ')}). Open one case for each`)
  if (receiver.startsWith('C')) throw new TraceError(`The money went to a contract, ${receiver}. Start from the transaction where an account got it`)
  return { victims: [...victims], receiver, since: new Date(since).toISOString() }
}
