/** The connection with the browser extension of the person. It only ever gives us their address. */
import * as varial from '@stellar/varial-sdk'
import { Said } from './dom.ts'
import { say } from './lang.ts'

/** The wallet answers with an error field instead of throwing. */
export async function ask<T extends object>(answer: Promise<T & { error?: { message: string } }>): Promise<T> {
  const { error, ...result } = await answer
  if (error) throw new Said(say(`Your wallet said: ${error.message}`, `Tu cartera respondió: ${error.message}`))
  return result as T
}

let address = ''
export const connected = (): string => address
function use(account: string): string {
  address = account
  dispatchEvent(new Event('wallet'))
  return account
}

/** Asks the person, unless they already allowed this page. */
export async function connect(): Promise<string> {
  const { isConnected } = await varial.isConnected()
  if (!isConnected) {
    throw new Said(say(
      'No Stellar wallet answered. Open this page in a browser with the Varial (Freighter) extension.',
      'No respondió ninguna cartera de Stellar. Abre esta página en un navegador con la extensión Varial (Freighter).',
    ))
  }
  return use((await ask(varial.requestAccess())).address)
}

/** Remembers a person who allowed this page before. Never opens the wallet. */
export async function reconnect(): Promise<void> {
  if (!(await varial.isConnected()).isConnected || !(await varial.isAllowed()).isAllowed) return
  const { address: account } = await varial.getAddress()
  if (account) use(account)
}

export async function disconnect(): Promise<void> {
  use('')
  await varial.disconnect()
}

export const network = async (): Promise<string> => (await ask(varial.getNetwork())).networkPassphrase
