import { normalizeMyPhone, phoneProblem, formatMyPhone } from '../../lib/phone'
import { test, eq, ok, done } from './harness'

test('accepts the usual ways of typing a Malaysian mobile number', () => {
  eq(normalizeMyPhone('012-345 6789'), '60123456789')
  eq(normalizeMyPhone('0123456789'), '60123456789')
  eq(normalizeMyPhone('+60123456789'), '60123456789')
  eq(normalizeMyPhone('+60 12-345 6789'), '60123456789')
  eq(normalizeMyPhone('60123456789'), '60123456789')
  eq(normalizeMyPhone('011-2345 6789'), '601123456789')
})

test('refuses landlines, short, long and foreign numbers', () => {
  eq(normalizeMyPhone('04-123 4567'), null)
  eq(normalizeMyPhone('012-345 678'), null)
  eq(normalizeMyPhone('012-345 67890'), null)
  eq(normalizeMyPhone('011-2345 678'), null)
  eq(normalizeMyPhone('+65 9123 4567'), null)
  eq(normalizeMyPhone('123456789'), null)
})

test('explains the problem while typing', () => {
  eq(phoneProblem(''), '')
  eq(phoneProblem('012-345 6789'), '')
  ok(phoneProblem('012-34').startsWith('Incomplete number'), 'incomplete')
  ok(phoneProblem('04-1234567').includes('starting with 01'), 'landline')
  ok(phoneProblem('012abc').includes('numbers only'), 'letters')
  ok(phoneProblem('012-345 678901').startsWith('Too many'), 'too long')
})

test('formats for display', () => {
  eq(formatMyPhone('60123456789'), '+60 12-345 6789')
  eq(formatMyPhone('601123456789'), '+60 11-2345 6789')
})

done()
