import { issuerOf, XLM } from './movements.ts'
import type { Source } from './source.ts'
import { balanceLine, type Trace } from './trace.ts'

/** What an issuer can do about one balance of its asset. */
export interface IssuerPower {
  account: string
  asset: string
  issuer: string
  /** Domain the issuer declares on the ledger. */
  homeDomain: string | null
  canFreeze: boolean
  /** Set per balance: only those opened after the issuer enabled clawback can be clawed back. */
  canClawBack: boolean
}

/** Issuer powers over every balance that still holds reported funds. XLM has no issuer, so it is never listed. */
export async function issuerPowers(source: Source, { holdings }: Pick<Trace, 'holdings'>): Promise<IssuerPower[]> {
  const issued = holdings.filter(({ asset, held }) => asset !== XLM && held > 0n)
  return Promise.all(issued.map(async ({ account, asset }) => {
    const issuer = issuerOf(asset)
    const [issuing, holding] = await Promise.all([source.account(issuer), source.account(account)])
    return {
      account,
      asset,
      issuer,
      homeDomain: issuing?.home_domain ?? null,
      canFreeze: issuing?.flags.auth_revocable ?? false,
      canClawBack: balanceLine(holding, asset)?.is_clawback_enabled ?? false,
    }
  }))
}
