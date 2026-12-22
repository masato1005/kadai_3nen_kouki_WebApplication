import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

let moduleId = 0
function moduleUrl(source) {
  const output = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } }).outputText
  return `data:text/javascript;base64,${Buffer.from(`${output}\n// 検証モジュール ${moduleId++}`).toString('base64')}`
}
const sessionSource = await readFile(new URL('../src/auth/adminSession.ts', import.meta.url), 'utf8')
const session = await import(moduleUrl(sessionSource))

for (const [value, message] of [['', 'PINを入力してください。'], ['12345', 'PINは6桁で入力してください。'],
  ['1234567', 'PINは6桁で入力してください。'], ['12a456', 'PINは半角数字で入力してください。'],
  ['１２３４５６', 'PINは半角数字で入力してください。'], ['907428', '']]) {
  test(`PIN検証：${value ? message || '先頭ゼロを含む6桁は有効' : '未入力'}`, () => assert.equal(session.pinError(value), message))
}
test('無操作時間は10分固定で、境界の直前は有効・境界で失効する', () => {
  assert.equal(session.ADMIN_IDLE_MS, 600_000)
  const activity = { lastActivity: 1000, locked: false, pendingLogout: false }
  assert.equal(session.adminActivityExpired(activity, 600_999), false)
  assert.equal(session.adminActivityExpired(activity, 601_000), true)
})
test('保存済み時刻を読み込んでも現在時刻に置き換えない', () => {
  const activity = { lastActivity: 1000, locked: false, pendingLogout: false }
  assert.deepEqual(session.readAdminActivity({ getItem: () => JSON.stringify(activity) }, 5000), activity)
})
test('未来時刻・不正JSON・保存不可を認証済み情報として使わない', () => {
  assert.equal(session.readAdminActivity({ getItem: () => '{bad' }), null)
  assert.equal(session.readAdminActivity({ getItem: () => { throw new Error('blocked') } }), null)
  assert.equal(session.readAdminActivity({ getItem: () => JSON.stringify({ lastActivity: 6000, locked: false, pendingLogout: false }) }, 5000), null)
})
test('終了待ちのロックは時間内でも解除しない', () => {
  assert(session.adminActivityExpired({ lastActivity: 1000, locked: true, pendingLogout: true }, 1001))
})

async function client(t, fetchMock) {
  const previous = { window: globalThis.window, fetch: globalThis.fetch }
  globalThis.window = { location: { origin: 'http://localhost:5173' }, setTimeout, clearTimeout }
  const calls = []
  globalThis.fetch = async (url, init) => { calls.push({ url: String(url), init }); return fetchMock(url, init) }
  t.after(() => { globalThis.fetch = previous.fetch; if (previous.window === undefined) delete globalThis.window; else globalThis.window = previous.window })
  const commonSource = (await readFile(new URL('../src/api/studentAuth.ts', import.meta.url), 'utf8')).replace('import.meta.env.VITE_API_BASE_URL', "''")
  const commonUrl = moduleUrl(commonSource)
  const queryUrl = moduleUrl(await readFile(new URL('../src/api/adminSearchQuery.ts', import.meta.url), 'utf8'))
  const source = (await readFile(new URL('../src/api/adminAuth.ts', import.meta.url), 'utf8'))
    .replace("'./studentAuth'", JSON.stringify(commonUrl)).replace("'./adminSearchQuery'", JSON.stringify(queryUrl))
  return { api: await import(moduleUrl(source)), common: await import(commonUrl), calls }
}
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
const csrf = () => json({ token: 'mock-csrf-only', headerName: 'X-Test-CSRF' })

test('API-02はpin文字列のみを正しいURL・Cookie・CSRF・JSONで送信する', async t => {
  const { api, calls } = await client(t, url => url.pathname.endsWith('/csrf') ? csrf() : json({ role: 'ADMIN' }))
  assert.deepEqual(await api.adminLogin({ pin: '907428' }), { role: 'ADMIN' })
  assert.deepEqual(calls.map(call => new URL(call.url).pathname), ['/api/auth/csrf', '/api/auth/admin/login'])
  assert.deepEqual(JSON.parse(calls[1].init.body), { pin: '907428' })
  assert.equal(calls[1].init.method, 'POST'); assert.equal(calls[1].init.headers['X-Test-CSRF'], 'mock-csrf-only')
  for (const call of calls) { assert.equal(call.init.credentials, 'include'); assert.equal(call.init.cache, 'no-store'); assert.equal(call.init.redirect, 'error') }
})
test('CSRF取得失敗時はPINをPOSTしない', async t => {
  const { api, calls } = await client(t, () => json({}, 500))
  await assert.rejects(api.adminLogin({ pin: '907428' })); assert.equal(calls.length, 1)
})

test('API-29の401をPIN誤りと表示せず、認証POSTも送らない', async t => {
  const { api, calls } = await client(t, () => json({}, 401))
  await assert.rejects(api.adminLogin({ pin: '907428' }), error => {
    assert.equal(error.kind, 'response')
    assert(!api.adminErrorMessage(error, true).includes('PINが正しくありません'))
    return true
  })
  assert.equal(calls.length, 1)
})
for (const status of [401, 403, 500]) {
  test(`API-02の${status}を成功として扱わない`, async t => {
    const { api } = await client(t, url => url.pathname.endsWith('/csrf') ? csrf() : json({}, status))
    await assert.rejects(api.adminLogin({ pin: '907428' }), error => error.status === status)
  })
}
test('200でもADMIN以外・不正JSON構造は拒否する', async t => {
  const { api } = await client(t, url => url.pathname.endsWith('/csrf') ? csrf() : json({ role: 'STUDENT' }))
  await assert.rejects(api.adminLogin({ pin: '907428' }), error => error.kind === 'response')
})
test('API-30で管理者の再確認を行い、業務API・CSRF取得・Query・Bodyを使わない', async t => {
  const { api, calls } = await client(t, () => json({ role: 'ADMIN' }))
  assert.equal(await api.verifyAdminSession(), undefined)
  assert.equal(calls.length, 1)
  assert.equal(new URL(calls[0].url).pathname, '/api/admin/me')
  assert.equal(new URL(calls[0].url).search, '')
  assert.equal(calls[0].init.method ?? 'GET', 'GET')
  assert.equal(calls[0].init.body, undefined)
  assert.deepEqual(calls[0].init.headers, { Accept: 'application/json' })
  assert.equal(calls[0].init.credentials, 'include'); assert.equal(calls[0].init.cache, 'no-store')
})

for (const body of [null, [], {}, { role: 'STUDENT' }, { role: 'admin' }, { role: 1 }, { items: [], totalElements: 0 }]) {
  test(`API-30の200でも不正な管理者応答を拒否する：${JSON.stringify(body)}`, async t => {
    const { api } = await client(t, () => json(body))
    await assert.rejects(api.verifyAdminSession(), error => error.kind === 'response')
  })
}
for (const status of [401, 403, 500]) {
  test(`API-30の${status}をクライアントで区別して呼出元へ返す`, async t => {
    const { api } = await client(t, () => json({}, status))
    await assert.rejects(api.verifyAdminSession(), error => error.kind === 'http' && error.status === status)
  })
}
test('API-30の通信失敗にはHTTPステータスを付けず、認証失効へ変換しない', async t => {
  const { api } = await client(t, () => { throw new TypeError('fixture offline') })
  await assert.rejects(api.verifyAdminSession(), error => error.kind === 'network' && error.status === undefined)
})
test('管理者専用APIの404を認証成功へ置き換えない', async t => {
  const { api } = await client(t, () => json({}, 404))
  await assert.rejects(api.verifyAdminSession(), error => error.status === 404)
})
test('ログアウトも既存API-03をCSRF付き・Bodyなしで使用し、成功後にCSRFを再取得する', async t => {
  const { api, calls } = await client(t, url => url.pathname.endsWith('/csrf') ? csrf() : new Response(null, { status: 204 }))
  await api.adminLogout()
  assert.deepEqual(calls.map(call => new URL(call.url).pathname), ['/api/auth/csrf', '/api/auth/logout', '/api/auth/csrf'])
  assert.equal(new URL(calls[1].url).pathname, '/api/auth/logout'); assert.equal(calls[1].init.method, 'POST')
  assert.equal(calls[1].init.body, undefined)
})
test('ログアウトの403は失敗として残し、既に失効した401は終了済みとして扱う', async t => {
  let status = 403
  const { api, calls } = await client(t, url => url.pathname.endsWith('/csrf') ? csrf() : json({}, status))
  await assert.rejects(api.adminLogout(), error => error.status === 403)
  status = 401; await api.adminLogout()
  assert.deepEqual(calls.map(call => new URL(call.url).pathname), ['/api/auth/csrf', '/api/auth/logout', '/api/auth/csrf', '/api/auth/logout', '/api/auth/csrf'])
})
test('PIN認証失敗は管理者用のメッセージにし、サーバー詳細を表示しない', async t => {
  const { api, common } = await client(t, () => json({}))
  assert.equal(api.adminErrorMessage(new common.AuthApiError('http', 401), true), 'PINが正しくありません。')
  assert(!api.adminErrorMessage(new Error('SENSITIVE_INTERNAL_DETAIL')).includes('SENSITIVE_INTERNAL_DETAIL'))
})

test('ログアウト後のCSRF取得が500でも成功を維持し、次回PIN認証では新しいトークンを取得する', async t => {
  let csrfGets = 0
  const { api, calls } = await client(t, url => {
    if (url.pathname.endsWith('/csrf')) {
      csrfGets++
      return csrfGets === 2 ? json({}, 500) : json({ token: `mock-token-${csrfGets}`, headerName: 'X-Test-CSRF' })
    }
    return url.pathname.endsWith('/logout') ? new Response(null, { status: 204 }) : json({ role: 'ADMIN' })
  })
  await api.adminLogout()
  assert.deepEqual(await api.adminLogin({ pin: '907428' }), { role: 'ADMIN' })
  assert.deepEqual(calls.map(call => new URL(call.url).pathname), [
    '/api/auth/csrf', '/api/auth/logout', '/api/auth/csrf', '/api/auth/csrf', '/api/auth/admin/login',
  ])
  assert.equal(calls[1].init.headers['X-Test-CSRF'], 'mock-token-1')
  assert.equal(calls[4].init.headers['X-Test-CSRF'], 'mock-token-3')
})

test('ログアウト成功後のCSRF取得が通信失敗してもログアウトを失敗扱いにしない', async t => {
  let csrfGets = 0
  const { api, calls } = await client(t, url => {
    if (url.pathname.endsWith('/csrf')) {
      if (++csrfGets === 2) throw new TypeError('mock transport failure')
      return csrf()
    }
    return new Response(null, { status: 204 })
  })
  await api.adminLogout()
  assert.equal(calls.length, 3)
})

test('成功後と次回ログイン前のCSRFが不正な場合も古いトークンでPINを送信しない', async t => {
  let csrfGets = 0
  const { api, calls } = await client(t, url => url.pathname.endsWith('/csrf')
    ? (++csrfGets === 1 ? csrf() : json({ token: '', headerName: 'X-Test-CSRF' }))
    : new Response(null, { status: 204 }))
  await api.adminLogout()
  await assert.rejects(api.adminLogin({ pin: '907428' }), error => error.kind === 'response')
  assert.equal(calls.filter(call => new URL(call.url).pathname.endsWith('/admin/login')).length, 0)
  assert.equal(calls.length, 4)
})

for (const status of [403, 500, 'network']) {
  test(`API-03の${status}では失敗を返し、成功後のCSRF取得へ進まない`, async t => {
    const { api, calls } = await client(t, url => {
      if (url.pathname.endsWith('/csrf')) return csrf()
      if (status === 'network') throw new TypeError('mock transport failure')
      return json({}, status)
    })
    await assert.rejects(api.adminLogout(), error => status === 'network' ? error.kind === 'network' : error.status === status)
    assert.deepEqual(calls.map(call => new URL(call.url).pathname), ['/api/auth/csrf', '/api/auth/logout'])
  })
}
