/**
 * What Stellar's validators froze by a vote (CAP-77).
 * It is the only freeze that reaches XLM, which has no issuer.
 */
import { Asset, StrKey, xdr } from '@stellar/stellar-sdk'

/** The ledger key where the network keeps the list. */
export const FROZEN_LIST = xdr.LedgerKey.configSetting(
  new xdr.LedgerKeyConfigSetting({ configSettingId: xdr.ConfigSettingId.configSettingFrozenLedgerKeys }),
).toXDR('base64')

/** Reads the list: an account, or 'account|CODE:ISSUER' when only that balance is frozen. Contract data is left out. */
export function readFrozenList(entry: string): string[] {
  const data = xdr.LedgerEntryData.fromXDR(entry, 'base64')
  if (data.type !== 'configSetting' || data.configSetting.type !== 'configSettingFrozenLedgerKeys') throw new Error('Not the list of frozen accounts')
  return data.configSetting.frozenLedgerKeys.keys.flatMap(({ value }) => {
    const key = xdr.LedgerKey.fromXDR(value)
    if (key.type === 'account') return [addressOf(key.account.accountId)]
    if (key.type !== 'trustline' || key.trustLine.asset.type === 'assetTypePoolShare') return []
    return [`${addressOf(key.trustLine.accountId)}|${Asset.fromOperation(key.trustLine.asset as xdr.Asset)}`]
  })
}
const addressOf = ({ ed25519 }: xdr.PublicKey) => StrKey.encodeEd25519PublicKey(ed25519.value)

export const isFrozenByVote = (frozen: ReadonlySet<string>, account: string, asset: string): boolean =>
  frozen.has(account) || frozen.has(`${account}|${asset}`)
