import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import ts from 'typescript'

// サーバーやDBは使用せず、クライアントを読み込む前にすべてのfetchをモックに置き換える。
const source = await readFile(new URL('../src/api/studentAuth.ts', import.meta.url), 'utf8')
let moduleId = 0
async function client(t, fetchMock, timer = setTimeout, config = {}) {
  const previous = { window: globalThis.window, fetch: globalThis.fetch }
  globalThis.window = {
    location: { origin: config.origin ?? 'http://localhost:5173' }, setTimeout: timer, clearTimeout,
  }
  const calls = []
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init })
    assert.equal(init.credentials, 'include')
    assert.equal(init.cache, 'no-store')
    assert.equal(init.redirect, 'error')
    return fetchMock(url, init)
  }
  t.after(() => {
    if (previous.window === undefined) delete globalThis.window
    else globalThis.window = previous.window
    globalThis.fetch = previous.fetch
  })
  const output = ts.transpileModule(
    source.replace('import.meta.env.VITE_API_BASE_URL', JSON.stringify(config.base ?? '')).replace('import.meta.env?.DEV', String(config.dev ?? false)),
    { compilerOptions: { target: ts.ScriptTarget.ES2023, module: ts.ModuleKind.ESNext } },
  ).outputText + `\n// isolated test module ${moduleId++}`
  const api = await import(`data:text/javascript;base64,${Buffer.from(output).toString('base64')}`)
  return { api, calls }
}
const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json' },
})
const csrf = () => json({ token: 'mock-csrf-only', headerName: 'X-Test-CSRF' })
const student = { studentId: '000test01', name: 'テスト用学生' }

test('ログイン時にAPI仕様に沿ったJSON、Cookie送信設定、CSRFヘッダーを使用する', async t => {
  const input = { studentId: student.studentId, password: ' mock password ' }
  const { api, calls } = await client(t, url => url.pathname.endsWith('/csrf')
    ? csrf() : json({ ...student, role: 'STUDENT' }))
  assert.deepEqual(await api.studentLogin(input), { ...student, role: 'STUDENT' })
  assert.deepEqual(calls.map(c => new URL(c.url).pathname), ['/api/auth/csrf', '/api/auth/students/login'])
  assert.equal(calls[1].init.method, 'POST')
  assert.deepEqual(JSON.parse(calls[1].init.body), input)
  assert.equal(calls[1].init.headers['X-Test-CSRF'], 'mock-csrf-only')
})

test('API-04の学生情報をレスポンスのroleなしで読み取れる', async t => {
  const { api, calls } = await client(t, () => json(student))
  assert.deepEqual(await api.getStudentMe(), { ...student, role: 'STUDENT' })
  assert.equal(new URL(calls[0].url).pathname, '/api/students/me')
  assert.equal(calls[0].init.method ?? 'GET', 'GET')
  assert.equal(calls[0].init.body, undefined)
})

test('ログアウト時にCSRFを取得し、BodyなしのPOSTで204を受け付ける', async t => {
  const { api, calls } = await client(t, url => url.pathname.endsWith('/csrf')
    ? csrf() : new Response(null, { status: 204 }))
  await api.studentLogout()
  assert.equal(new URL(calls[1].url).pathname, '/api/auth/logout')
  assert.equal(calls[1].init.method, 'POST')
  assert.equal(calls[1].init.body, undefined)
  assert.equal(calls[1].init.headers['X-Test-CSRF'], 'mock-csrf-only')
})

for (const status of [400, 401, 403, 500]) {
  test(`HTTP ${status}を区別し、内部エラーの詳細を表示しない`, async t => {
    const { api } = await client(t, () => json({ message: 'INTERNAL_DETAIL' }, status))
    await assert.rejects(api.getStudentMe(), error => {
      assert.equal(error.status, status)
      assert.equal(error.kind, 'http')
      assert(!api.authErrorMessage(error).includes('INTERNAL_DETAIL'))
      return true
    })
  })
}

for (const body of [null, [], { studentId: 123, name: 'mock' }, { studentId: 'mock', name: null },
  { studentId: '', name: 'mock' }, { studentId: '12345678901', name: 'mock' }]) {
  test(`API-04の不正なレスポンス形式を拒否する：${JSON.stringify(body)}`, async t => {
    const { api } = await client(t, () => json(body))
    await assert.rejects(api.getStudentMe(), error => error.kind === 'response')
  })
}

test('ADMINロールのログイン応答を学生用クライアントが拒否する', async t => {
  const { api } = await client(t, url => url.pathname.endsWith('/csrf')
    ? csrf() : json({ ...student, role: 'ADMIN' }))
  await assert.rejects(api.studentLogin({ studentId: student.studentId, password: 'mock' }),
    error => error.kind === 'response')
})

test('成功応答がHTMLまたは不正なJSONの場合は拒否する', async t => {
  let malformed = false
  const { api } = await client(t, () => new Response(malformed ? '{bad-json' : '<html/>', {
    headers: { 'Content-Type': malformed ? 'application/json' : 'text/html' },
  }))
  await assert.rejects(api.getStudentMe(), error => error.kind === 'response')
  malformed = true
  await assert.rejects(api.getStudentMe(), error => error.kind === 'response')
})

test('通信エラーをHTTPステータスなしで扱い、安全なメッセージを返す', async t => {
  const { api } = await client(t, () => { throw new TypeError('mock transport failure') })
  await assert.rejects(api.getStudentMe(), error => {
    assert.equal(error.kind, 'network')
    assert.equal(error.status, undefined)
    assert.match(api.authErrorMessage(error), /接続できません/)
    return true
  })
})

test('タイムアウト時にfetchを中断し、未認証エラーと区別する', async t => {
  const { api } = await client(t, (_url, init) => new Promise((_resolve, reject) => {
    init.signal.addEventListener('abort', () => reject(new DOMException('mock abort', 'AbortError')))
  }), callback => { queueMicrotask(callback); return 0 })
  await assert.rejects(api.getStudentMe(), error => error.kind === 'timeout' && error.status === undefined)
})

test('CSRF取得失敗時は認証情報のPOSTを送信しない', async t => {
  const { api, calls } = await client(t, () => json({ token: '', headerName: 'X-Test-CSRF' }))
  await assert.rejects(api.studentLogin({ studentId: student.studentId, password: 'mock' }),
    error => error.kind === 'response')
  assert.equal(calls.length, 1)
})

test('呼出元の中断で通信を停止し、15秒タイムアウトとは独立して後片付けする', async t => {
  let transportSignal, cleared = 0, removed = 0
  const controller = new AbortController()
  const originalRemove = controller.signal.removeEventListener.bind(controller.signal)
  controller.signal.removeEventListener = (...args) => { removed++; originalRemove(...args) }
  const { api } = await client(t, (_url, init) => new Promise((_resolve, reject) => {
    transportSignal = init.signal
    init.signal.addEventListener('abort', () => reject(new DOMException('Cancelled', 'AbortError')), { once: true })
  }))
  window.clearTimeout = id => { cleared++; clearTimeout(id) }
  const pending = api.request('/api/found-items/1', { signal: controller.signal })
  controller.abort()
  await assert.rejects(pending)
  assert.equal(transportSignal.aborted, true)
  assert.equal(cleared, 1)
  assert.equal(removed, 1)
})

test('開始前に中断済みのシグナルもfetchへ引き継ぐ', async t => {
  const controller = new AbortController()
  controller.abort()
  const { api } = await client(t, (_url, init) => {
    assert.equal(init.signal.aborted, true)
    throw new DOMException('Cancelled', 'AbortError')
  })
  await assert.rejects(api.request('/api/found-items/1', { signal: controller.signal }))
})

for(const [name,config,allowed] of [
 ['開発時LANの同一オリジンHTTP', {origin:'http://192.168.254.5:5173',dev:true},true],
 ['本番LANのHTTP拒否', {origin:'http://192.168.254.5:5173',dev:false},false],
 ['開発時も別オリジンLANのHTTP拒否', {origin:'http://192.168.254.5:5173',base:'http://192.168.254.6:18074',dev:true},false],
 ['開発時も絶対LAN HTTP設定を拒否し相対APIへ統一', {origin:'http://192.168.254.5:5173',base:'http://192.168.254.5:5173',dev:true},false],
 ['本番HTTPSは維持', {origin:'https://lostfound.example',dev:false},true],
 ['開発時もURL内認証情報を拒否', {origin:'http://192.168.254.5:5173',base:'https://user:password@lostfound.example',dev:true},false],
]) test(name,async t=>{
 const {api,calls}=await client(t,csrf,setTimeout,config)
 if(allowed){await api.getCsrfToken();assert.equal(new URL(calls[0].url).origin,config.origin);assert.equal(new URL(calls[0].url).pathname,'/api/auth/csrf')}
 else {await assert.rejects(api.getCsrfToken(),error=>error.kind==='configuration');assert.equal(calls.length,0)}
})
