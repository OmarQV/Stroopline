import type { Case } from './case.ts'
import type { Network } from './source.ts'

// Pin the exact deployment and network. A token ticker, SAC or label alone
// does not identify a bridge. Keep these annotations outside signed data.
const circle = 'https://developers.circle.com/cctp/references/stellar-contracts'
const layerZero = 'https://developers.stellar.org/docs/tokens/usdt0-layerzero'
const deployments: [Network, string, string, string][] = [
  ['testnet', 'CALTBA5S6GRJEHAXFP45LGGLKWWAF7HTZCPNUBUJF2HWWRRLQNV35AIV', 'LayerZero · EndpointV2', 'https://docs.layerzero.network/v2/deployments/chains/stellar-testnet'],
  ['testnet', 'CDNG7HXAPBWICI2E3AUBP3YZWZELJLYSB6F5CC7WLDTLTHVM74SLRTHP', 'Circle CCTP · TokenMessengerMinter', circle],
  ['testnet', 'CBJ6MTCKKZG73PMDZCJMSFRD7DQEMI4FKDH7CGDSV4W6FHCRBCQAVVJY', 'Circle CCTP · MessageTransmitter', circle],
  ['testnet', 'CA66Q2WFBND6V4UEB7RD4SAXSVIWMD6RA4X3U32ELVFGXV5PJK4T4VSZ', 'Circle CCTP · Forwarder', circle],
  ['mainnet', 'CAE2G5Z77UP7GYPYGFOWFGW7C7J6I4YP2AFGSADRKQY62SYUFLPNFTXL', 'Circle CCTP · TokenMessengerMinter', circle],
  ['mainnet', 'CACMENFFJPJMSDAJQLX4R7K3SFZIW2LJSE3R2UMLGSWHFHS353FVXAZV', 'Circle CCTP · MessageTransmitter', circle],
  ['mainnet', 'CBZL2IH7F6BIDAA3WBNXYKIXSATJGMSW7K5P5MJ6STX5RXN47TZJDF5T', 'Circle CCTP · Forwarder', circle],
  ['mainnet', 'CBOWOLFSDM5PZXNFIVDMP5NZ7U2GSIHED6H6R446QOHF266XINKUMMF6', 'LayerZero · USDT0 OFT', layerZero],
  ['mainnet', 'CCQLLRE5JBAWYCW3KTWOIWLMFDUOKROQVZNSALQMGOSXNW3ERUOWTZGK', 'LayerZero · EndpointV2', layerZero],
]

export function bridge(network: Network, account: string) {
  const row = deployments.find(([net, id]) => net === network && id === account)
  return row && { name: row[2], source: row[3] }
}

export function addresses(subject: Case): Set<string> {
  return new Set([...subject.input.victims, subject.input.receiver,
    ...subject.holdings.map(h => h.account), ...subject.stops.map(s => s.account),
    ...subject.movements.flatMap(m => [m.from, m.to ?? '']),
    ...subject.balances.map(b => b.asset.split(':')[1] ?? ''),
    ...subject.review?.contracts.map(c => c.address) ?? []].filter(id => /^[GC][A-Z2-7]{55}$/.test(id)))
}

/** Warn on similar visible ends. Never infer malicious intent or merge identities. */
export function similarAddresses(ids: Iterable<string>) {
  const groups = new Map<string, Set<string>>()
  for (const id of ids) {
    const key = id.slice(0, 5) + id.slice(-4)
    const group = groups.get(key) ?? new Set<string>()
    group.add(id)
    groups.set(key, group)
  }
  return [...groups.values()].filter(group => group.size > 1)
}
