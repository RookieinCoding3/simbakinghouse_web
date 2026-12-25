// Order alerts (Web Push), pickup codes and the "send it myself" text.
process.env.FIREBASE_PRIVATE_KEY = 'unit-test-secret'
import crypto from 'crypto'
import fs from 'fs'
import https from 'https'
import os from 'os'
import path from 'path'
import { execFileSync } from 'child_process'
import type { AddressInfo } from 'net'
import { vapidKeys, parseSubscription, pushToDevice } from '../../lib/server/ownerPush'
import { pickupCodeFor, pickupCodeMatches } from '../../lib/server/pickupCode'
import { manualOrderText } from '../../lib/orderMessages'
import { orderIdFromScan, pickupCodeFromScan } from '../../lib/admin/scanText'

let failed = 0
const ok = (name: string, cond: boolean) => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`)
  if (!cond) failed++
}

const k = vapidKeys()
const device = crypto.createECDH('prime256v1')
device.generateKeys()
const sub = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: device.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') } }
ok('Apple, Google, Mozilla and Windows push addresses accepted', ['https://web.push.apple.com/a', 'https://fcm.googleapis.com/fcm/send/a', 'https://updates.push.services.mozilla.com/a', 'https://wns2-sg2p.notify.windows.com/a'].every((endpoint) => parseSubscription({ ...sub, endpoint })))
ok('any other address refused', ['http://web.push.apple.com/a', 'https://apple.com/a', 'https://evilpush.apple.com.x.io/a', 'https://169.254.169.254/a', 'https://fcm.googleapis.com:8443/a'].every((endpoint) => !parseSubscription({ ...sub, endpoint })))

const code = pickupCodeFor('SBH-0042', 'token-a')!
ok('pickup code matches only its own order and token', pickupCodeMatches('SBH-0042', 'token-a', code) && !pickupCodeMatches('SBH-0043', 'token-a', code) && !pickupCodeMatches('SBH-0042', 'token-b', code))
ok('malformed codes refused without throwing', ['', 'x', code.slice(1), 'é'.repeat(20)].every((c) => !pickupCodeMatches('SBH-0042', 'token-a', c)))
ok('orders without a token have no pickup code', pickupCodeFor('SBH-0042', undefined) === null && !pickupCodeMatches('SBH-0042', undefined, code))
ok('scanner reads customer QR, bag tag and order link', pickupCodeFromScan(`SBH-0042.${code}`) === code && orderIdFromScan(`SBH-0042.${code}`) === 'SBH-0042' && pickupCodeFromScan('SBH-0042') === null && orderIdFromScan('https://x/order/SBH-0042?t=1') === 'SBH-0042')

const o = { orderId: 'SBH-0042', customerName: 'Mei Ling', accessToken: 'tok', cancelReason: 'Out of butter', items: [], estimatedTotal: 5 }
const cancelled = manualOrderText('order_cancelled', o, 'https://shop')
ok('manual cancel message has the reorder link instead of a button', cancelled.includes('https://shop/reorder?orderId=SBH-0042.tok') && !cancelled.includes('button'))
ok('manual ready message links to the pickup QR', manualOrderText('order_ready', o, 'https://shop').includes('https://shop/order/SBH-0042?t=tok#pickup-qr'))

// The real send function, against a local HTTPS "push service".
async function realSend() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbh-push-'))
  const [key, cert] = [path.join(dir, 'k.pem'), path.join(dir, 'c.pem')]
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost', '-keyout', key, '-out', cert], { stdio: 'ignore' })
  const got: { headers: https.RequestOptions['headers']; body: Buffer }[] = []
  const server = https.createServer({ key: fs.readFileSync(key), cert: fs.readFileSync(cert) }, (req, res) => {
    const chunks: Buffer[] = []
    req.on('data', (c) => chunks.push(c))
    req.on('end', () => {
      got.push({ headers: req.headers, body: Buffer.concat(chunks) })
      res.writeHead(201).end()
    })
  })
  await new Promise<void>((r) => server.listen(0, r))
  https.globalAgent.options.ca = fs.readFileSync(cert)
  const sent = await pushToDevice({ ...sub, endpoint: `https://localhost:${(server.address() as AddressInfo).port}/device` }, { title: 'New order', body: 'SBH-0042', path: '/admin/orders/SBH-0042', tag: 'SBH-0042' })
  server.close()
  fs.rmSync(dir, { recursive: true })
  ok('an alert is really sent to the push service', sent && got.length === 1)
  if (!got.length) return

  const jwt = String((got[0].headers as Record<string, string>).authorization).match(/t=([^,\s]+)/)?.[1] ?? '..'
  const [h, p, s] = jwt.split('.')
  const pub = Buffer.from(k.publicKey, 'base64url')
  const verifyKey = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } })
  ok('it is signed with our key', crypto.verify('sha256', Buffer.from(`${h}.${p}`), { key: verifyKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')))

  // Decrypt as the phone would (RFC 8291, aes128gcm).
  const body = got[0].body
  const [salt, serverPub, cipher] = [body.subarray(0, 16), body.subarray(21, 21 + body[20]), body.subarray(21 + body[20])]
  const info = Buffer.concat([Buffer.from('WebPush: info\0'), device.getPublicKey(), serverPub])
  const ikm = Buffer.from(crypto.hkdfSync('sha256', device.computeSecret(serverPub), Buffer.from(sub.keys.auth, 'base64url'), info, 32))
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16))
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12))
  const d = crypto.createDecipheriv('aes-128-gcm', cek, nonce)
  d.setAuthTag(cipher.subarray(-16))
  const text = Buffer.concat([d.update(cipher.subarray(0, -16)), d.final()]).toString()
  ok('the phone can decrypt it and it names the order', text.includes('"path":"/admin/orders/SBH-0042"'))
}

realSend()
  .catch((e) => {
    console.error(e)
    failed++
  })
  .finally(() => process.exit(failed ? 1 : 0))
