import { base } from '../../supabase/functions/enterprise/contract.ts'
import { active, aside, code, get, link, main, nav, node, t, es } from './portal.ts'
const auth = new URL(base).origin + '/auth/v1'
const apikey = 'sb_publishable_zRlrsKfwbEQ7gD4MIVYcKw_hFT5x-x2'
let token = '',
  epoch = 0,
  expiration = 0
const logout = get<HTMLButtonElement>('#logout')
const account = get('#account')
const notice = node('p', '', 'notice')
notice.setAttribute('role', 'status')
const message = (text: string) => {
  notice.textContent = text
  notice.scrollIntoView({ block: 'nearest' })
}
const errorText = (status: number) =>
  (
    ({
      400: t('Check the form and try again.', 'Revisa el formulario e inténtalo otra vez.'),
      401: t('Check your session or invitation.', 'Comprueba tu sesión o invitación.'),
      403: t('Your role does not allow this action.', 'Tu rol no permite esta acción.'),
      404: t('Resource unavailable.', 'Recurso no disponible.'),
      409: t(
        'Limit, duplicate or destination not configured.',
        'Límite, duplicado o destino sin configurar.',
      ),
      413: t('File too large.', 'Archivo demasiado grande.'),
      422: t('Check the network, payment or evidence.', 'Comprueba la red, el pago o la evidencia.'),
      429: t(
        'Quota reached. Check your usage before retrying.',
        'Cuota agotada. Revisa el consumo antes de reintentar.',
      ),
    }) as Record<number, string>
  )[status] ||
  t(
    'Service unavailable. Check status before retrying.',
    'Servicio no disponible. Comprueba el estado antes de reintentar.',
  )
function button(label: string, action: () => Promise<void>, cls = '') {
  const b = document.createElement('button')
  b.textContent = label
  b.className = cls
  b.type = 'button'
  b.onclick = async () => {
    const current = epoch
    b.disabled = true
    notice.textContent = t('Working…', 'Procesando…')
    try {
      await action()
      if (notice.textContent === t('Working…', 'Procesando…')) notice.textContent = ''
    } catch (e) {
      if (current === epoch) message(e instanceof Issue ? e.message : errorText(503))
    } finally {
      b.disabled = false
    }
  }
  return b
}
class Issue extends Error {}
function field(label: string, type = 'text') {
  const input = document.createElement('input')
  input.type = type
  input.required = true
  input.placeholder = label
  input.setAttribute('aria-label', label)
  input.autocomplete = 'off'
  return input
}
function select(items: string[], title: string) {
  const s = document.createElement('select')
  s.setAttribute('aria-label', title)
  for (const item of items) s.add(new Option(item, item))
  return s
}
async function api(path: string, body?: object, method = body ? 'POST' : 'GET') {
  const current = epoch
  const r = await fetch(base + '/' + path, {
    method,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(100000),
    redirect: 'error',
  })
  const data = await r.json()
  if (current !== epoch) throw new Issue('')
  if (!r.ok) throw new Issue(errorText(r.status))
  return data
}
function clear() {
  epoch++
  token = ''
  window.clearTimeout(expiration)
  logout.hidden = true
  nav.replaceChildren()
  aside.replaceChildren()
  account.textContent = t('Private pilot', 'Piloto privado')
  main.replaceChildren()
  notice.textContent = ''
}
function login() {
  clear()
  document.body.classList.add('signin')
  const hero = node('div', '', 'hero'),
    intro = node('div'),
    form = document.createElement('form')
  intro.append(
    node('b', t('Enterprise access', 'Acceso empresarial')),
    node('h1', t('Your case workspace', 'Tu espacio de investigación')),
    node(
      'p',
      t(
        'Trace a transfer, preserve its evidence and reconcile payments with your team.',
        'Rastrea una transferencia, conserva la evidencia y concilia pagos con tu equipo.',
      ),
    ),
    link('./docs.html#workspace', t('Try the demo without signing in →','Probar la demo sin iniciar sesión →'), 'cta'),
    node('p'),
    link('./docs.html#pilot', t('Read the pilot guide →', 'Guía del piloto →')),
  )
  const email = field(t('Email', 'Correo'), 'email'),
    password = field(t('Password', 'Contraseña'), 'password')
  email.autocomplete = 'username'
  password.autocomplete = 'current-password'
  const submit = button(
    t('Sign in', 'Iniciar sesión'),
    async () => {
      if (!form.reportValidity()) {
        notice.textContent = ''
        return
      }
      const data = { email: email.value.trim(), password: password.value }
      password.value = ''
      const r = await fetch(auth + '/token?grant_type=password', {
        method: 'POST',
        headers: { apikey, 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
        redirect: 'error',
      })
      if (!r.ok)
        throw new Issue(
          t('Check your email, password and invitation.', 'Comprueba tu correo, contraseña e invitación.'),
        )
      const session = await r.json()
      token = session.access_token
      expiration = window.setTimeout(login, Math.max(0, (session.expires_in - 10) * 1000))
      logout.hidden = false
      document.body.classList.remove('signin')
      await dashboard()
    },
    'cta',
  )
  form.onsubmit = (e) => {
    e.preventDefault()
    submit.click()
  }
  form.onkeydown = (e) => {
    if (e.key === 'Enter' && e.target !== submit) {
      e.preventDefault()
      submit.click()
    }
  }
  email.name = 'email'
  password.name = 'password'
  form.append(
    node('h2', t('Team sign-in', 'Acceso de equipo')),
    email,
    password,
    submit,
    notice,
    node(
      'p',
      t(
        'Invitation required. Reloading this tab clears the session.',
        'Acceso por invitación. Recargar la pestaña borra la sesión.',
      ),
    ),
  )
  hero.append(intro, form)
  main.append(hero)
}
logout.onclick = () => {
  const bearer = token
  login()
  fetch(auth + '/logout?scope=local', {
    method: 'POST',
    headers: { apikey, Authorization: 'Bearer ' + bearer },
  }).catch(() => {})
}
const short = (value: string) => value.slice(0, 10) + '…' + value.slice(-5)
const stamp = (iso: string) => (iso ? new Date(iso).toLocaleString(es ? 'es-BO' : 'en-US') : '—')
const row = (...parts: (string | HTMLElement)[]) => {
  const r = node('div', '', 'row')
  r.append(...parts.map((v) => (typeof v === 'string' ? node('span', v) : v)))
  return r
}
const sections: Record<string, string> = {
  cases: t('Cases', 'Expedientes'),
  watch: t('Monitoring', 'Vigilancia'),
  events: t('Events', 'Eventos'),
  keys: t('API keys', 'Claves API'),
  webhooks: 'Webhooks',
  audit: t('Audit log', 'Auditoría'),
}
async function dashboard() {
  const current = ++epoch
  notice.textContent = t('Loading…', 'Cargando…')
  main.replaceChildren(notice)
  try {
    const usage = await api('usage')
    const owner = usage.role === 'owner',
      write = usage.role !== 'viewer'
    account.textContent = usage.name + '  /  ' + usage.role
    nav.replaceChildren(node('b', t('Workspace', 'Espacio')))
    const allowed = Object.keys(sections).filter((k) => owner || !['keys', 'webhooks', 'audit'].includes(k))
    const tab = allowed.find((k) => location.hash === '#' + k) || 'cases'
    for (const k of allowed) nav.append(link('#' + k, sections[k]!))
    nav.append(link('./docs.html#api', 'API Docs ↗'))
    active('#' + tab)
    aside.replaceChildren(
      node('b', t('Monthly usage', 'Consumo mensual')),
      node('strong', usage.used + ' / ' + usage.limit),
      node('p', t('Pilot · No charges', 'Piloto · Sin cobros')),
      link('./docs.html#limits', t('View limits →', 'Ver límites →')),
    )
    main.replaceChildren(node('h1', sections[tab]!), notice)
    const rows = await api(tab)
    notice.textContent = ''
    if (tab === 'webhooks') {
      main.append(
        node(
          'p',
          rows.configured
            ? t('Approved endpoint configured.', 'Destino aprobado configurado.')
            : t(
                'Ask the operator to configure your HTTPS destination and signing secret.',
                'Pide al operador que configure tu destino HTTPS y secreto de firma.',
              ),
        ),
        link('./docs.html#webhooks', t('Delivery guide →', 'Guía de entrega →')),
      )
      if (rows.configured || rows.enabled)
        main.append(
          button(rows.enabled ? t('Disable', 'Desactivar') : t('Enable', 'Activar'), async () => {
            await api(tab, { enabled: !rows.enabled })
            await dashboard()
          }),
        )
      return
    }
    if (tab === 'cases') {
      const totals = node('div', '', 'overview')
      const stats = [
        [t('Cases', 'Expedientes'), rows.length],
        ['Mainnet', rows.filter((r: { network: string }) => r.network === 'mainnet').length],
        ['Testnet', rows.filter((r: { network: string }) => r.network === 'testnet').length],
      ] as const
      for (const [title, n] of stats) {
        const unit = node('div')
        unit.append(node('span', title), node('strong', String(n)))
        totals.append(unit)
      }
      main.append(totals)
      if (write) investigate()
      main.append(node('h2', t('Saved evidence', 'Evidencia guardada') + ' · ' + rows.length))
      for (const item of rows) {
        const details = node('div')
        main.append(
          row(
            item.network,
            short(item.hash),
            stamp(item.created_at),
            button(t('Inspect', 'Revisar'), async () => {
              if (details.childElementCount) {
                details.replaceChildren()
                return
              }
              const record = await api('cases/' + item.id)
              const result = await api('recovery/' + item.id)
              const file = record.file
              const download = link(
                'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(file)),
                t('Download case', 'Descargar caso'),
              )
              download.download = item.id + '.case.json'
              details.append(node('pre', item.id + '\n' + file.hash), download)
              for (const b of result.balances)
                details.append(
                  node(
                    'p',
                    b.asset +
                      ' · ' +
                      t('Returned', 'Devuelto') +
                      ' ' +
                      b.returned +
                      ' / ' +
                      b.received +
                      ' stroops',
                  ),
                )
              if (write) {
                const tx = field(t('Return transaction hash', 'Hash de devolución'))
                details.append(
                  row(
                    tx,
                    button(t('Add receipt', 'Añadir recibo'), async () => {
                      await api('recovery/' + item.id, { transaction: tx.value.trim() })
                      await dashboard()
                      message(t('Receipt checked.', 'Recibo comprobado.'))
                    }),
                  ),
                  button(t('Prepare Linear draft', 'Preparar borrador de Linear'), async () => {
                    const draft = await api('tickets', { id: item.id })
                    const url = new URL(draft.linear)
                    if (url.origin !== 'https://linear.new') throw new Issue(errorText(503))
                    const a = link(url.href, draft.title + ' ↗')
                    a.target = '_blank'
                    a.rel = 'noreferrer'
                    details.append(a)
                  }),
                )
              }
              const timeline = document.createElement('details')
              timeline.append(
                node('summary', t('Timeline', 'Cronología')),
                node('pre', JSON.stringify(file.case.movements, null, 2)),
              )
              details.append(timeline)
            }),
          ),
          details,
        )
      }
    }
    if (tab === 'keys') {
      const label = field(t('Integration name', 'Nombre de integración')),
        role = select(['viewer', 'analyst'], 'Role')
      const box = node('div')
      main.append(
        node(
          'p',
          t(
            '90 days · Store the key in your server secrets.',
            '90 días · Guarda la clave en los secretos de tu servidor.',
          ),
        ),
        row(
          label,
          role,
          button(
            t('Create key', 'Crear clave'),
            async () => {
              if (box.childElementCount) {
                message(t('Save and hide the last key first.', 'Guarda y oculta la clave anterior primero.'))
                return
              }
              const result = await api(tab, { label: label.value.trim(), role: role.value })
              box.replaceChildren(
                node(
                  'p',
                  t('Shown once. Save before closing.', 'Se muestra una vez. Guarda antes de cerrar.'),
                ),
              )
              code(box, result.token)
              box.append(button(t('Hide and refresh', 'Ocultar y actualizar'), dashboard))
            },
            'cta',
          ),
        ),
        box,
      )
      for (const k of rows)
        main.append(
          row(
            k.label,
            k.role,
            stamp(k.expires_at),
            k.revoked_at ? t('Revoked', 'Revocada') : remove(tab, k.id, t('Revoke', 'Revocar')),
          ),
        )
    }
    if (tab === 'watch') {
      main.append(
        node(
          'p',
          t(
            'Testnet payments · View changes in Events.',
            'Pagos de Testnet · Consulta los cambios en Eventos.',
          ),
        ),
      )
      if (write) {
        const addr = field(t('Public address G…', 'Dirección pública G…'))
        main.append(
          row(
            addr,
            button(
              t('Watch', 'Vigilar'),
              async () => {
                await api(tab, { address: addr.value.trim() })
                await dashboard()
              },
              'cta',
            ),
          ),
        )
      }
      for (const w of rows)
        main.append(
          row(
            short(w.address),
            stamp(w.checked_at),
            ...(write ? [remove(tab, w.id, t('Remove', 'Quitar'))] : []),
          ),
        )
    }
    if (tab === 'events')
      for (const e of rows)
        main.append(
          row(
            stamp(e.created_at),
            e.kind,
            short(e.resource),
            e.delivered_at ? '✓ HTTPS' : e.attempts + ' HTTPS',
          ),
        )
    if (tab === 'audit')
      for (const a of rows)
        main.append(row(stamp(a.created_at), a.route, short(a.actor), a.allowed ? '✓' : '×'))
    if (!rows.length) main.append(node('p', t('No entries yet.', 'Aún no hay registros.'), 'empty'))
  } catch (e) {
    if (current === epoch) {
      message(e instanceof Issue ? e.message : errorText(503))
      main.append(button(t('Retry', 'Reintentar'), dashboard))
    }
  }
}
function remove(tab: string, id: string, label: string) {
  return button(label, async () => {
    if (confirm(label + ' · ' + short(id) + '?')) {
      await api(tab + '/' + id, undefined, 'DELETE')
      await dashboard()
    }
  })
}
function investigate() {
  const tx = field(t('Transaction hash', 'Hash de transacción')),
    network = select(['testnet', 'mainnet'], t('Network', 'Red'))
  const upload = field(t('Import a case file', 'Importar expediente'), 'file')
  upload.accept = '.json'
  const result = node('div')
  const preview = async (file: unknown) => {
    result.replaceChildren()
    const check = await api('verify', { file })
    if (!check.hashMatches || check.signature === 'invalid') throw new Issue(errorText(422))
    const signature =
      check.signature === 'missing'
        ? t('unsigned', 'sin firma')
        : check.signedByVictim
          ? t('signed by affected account', 'firma de cuenta afectada')
          : t('signed by another account', 'firma de otra cuenta')
    result.append(
      node('p', t('Digest matches · ', 'Huella correcta · ') + signature),
      node(
        'p',
        t(
          'Saving shares the complete file with your organization.',
          'Guardar comparte el archivo completo con tu organización.',
        ),
      ),
      button(
        t('Save case', 'Guardar expediente'),
        async () => {
          const saved = await api('cases', { file })
          await dashboard()
          message(saved.created ? t('Saved.', 'Guardado.') : t('Already on file.', 'Ya registrado.'))
        },
        'cta',
      ),
      node('pre', JSON.stringify(file, null, 2)),
    )
  }
  main.append(
    row(
      network,
      tx,
      button(
        t('Trace', 'Rastrear'),
        async () => {
          result.replaceChildren()
          const trace = await api('trace', { transaction: tx.value.trim(), network: network.value })
          await preview(trace.file)
        },
        'cta',
      ),
    ),
    row(
      upload,
      button(t('Check file', 'Verificar archivo'), async () => {
        const f = upload.files?.[0]
        if (!f || f.size > 400000) throw new Issue(errorText(422))
        result.replaceChildren()
        let parsed
        try {
          parsed = JSON.parse(await f.text())
        } catch {
          throw new Issue(errorText(422))
        }
        await preview(parsed.original ?? parsed)
      }),
    ),
    node(
      'p',
      t(
        'Verification sends the case to the API. Only the original file is imported from a recovery bundle.',
        'La verificación envía el expediente a la API. Del paquete de recuperación solo se importa el original.',
      ),
    ),
    result,
  )
}
window.onhashchange = () => {
  if (token) void dashboard()
}
login()
