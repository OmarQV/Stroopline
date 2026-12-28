/**
 * What Stellar's validators froze by a vote, and how to write it (CAP-77).
 * It is the only freeze that reaches XLM, which has no issuer.
 */
import { Address, Asset, Keypair, StrKey, xdr } from '@stellar/stellar-sdk'

/** The ledger key where the network keeps the list. */
export const FROZEN_LIST = xdr.LedgerKey.configSetting(
  new xdr.LedgerKeyConfigSetting({ configSettingId: xdr.ConfigSettingId.configSettingFrozenLedgerKeys }),
).toXDR('base64')

/** Reads the list: an account, or 'account|CODE:ISSUER' when only that balance is frozen. Contract data uses address|durability|key XDR. */
export function readFrozenList(entry: string): string[] {
  const data = xdr.LedgerEntryData.fromXDR(entry, 'base64')
  if (data.type !== 'configSetting' || data.configSetting.type !== 'configSettingFrozenLedgerKeys') throw new Error('Not the list of frozen accounts')
  return data.configSetting.frozenLedgerKeys.keys.flatMap(({ value }) => {
    const key = xdr.LedgerKey.fromXDR(value)
    if (key.type === 'account') return [addressOf(key.account.accountId)]
    if (key.type === 'contractData') {
      const { contract, key: field, durability } = key.contractData
      return [`${Address.fromScAddress(contract)}|${durability.name}|${field.toXDR('base64')}`]
    }
    if (key.type !== 'trustline' || key.trustLine.asset.type === 'assetTypePoolShare') return []
    return [`${addressOf(key.trustLine.accountId)}|${Asset.fromOperation(key.trustLine.asset as xdr.Asset)}`]
  })
}
const addressOf = ({ ed25519 }: xdr.PublicKey) => StrKey.encodeEd25519PublicKey(ed25519.value)

export const isFrozenByVote = (frozen: ReadonlySet<string>, account: string, asset: string): boolean =>
  frozen.has(account) || frozen.has(`${account}|${asset}`)

/** The network setting that validators vote on to freeze these accounts, as base64 XDR. */
export function freezeEntry(accounts: string[]): string {
  const keysToFreeze = accounts.map((account) =>
    xdr.LedgerKey.account(new xdr.LedgerKeyAccount({ accountId: Keypair.fromPublicKey(account).xdrAccountId() })).toXDR())
  return xdr.ConfigSettingEntry.configSettingFrozenLedgerKeysDelta(
    new xdr.FrozenLedgerKeysDelta({ keysToFreeze, keysToUnfreeze: [] }),
  ).toXDR('base64')
}
