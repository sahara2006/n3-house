export type Participant = { id: string; name: string; displayName: string }
export type TaxRate = 1 | 8 | 10
type Breakdown = {
  id: string
  title: string
  amount: number
  netAmount?: number
  participantIds: string[]
  taxRate?: TaxRate
}
export type Expense = {
  id: string
  title: string
  amount: number
  payerId: string
  participantIds: string[]
  discounts?: Record<string, number>
  breakdowns?: Breakdown[]
}
export type Rounding = 'none' | 'ceil10' | 'floor10'

export const taxIncluded = (net: number, rate: TaxRate | null) => net + (rate ? Math.floor(net * rate / 100) : 0)

function roundedShare(value: number, rounding: Rounding) {
  if (rounding === 'ceil10') return Math.ceil(value / 10) * 10
  if (rounding === 'floor10') return Math.floor(value / 10) * 10
  return value
}

export function parseAmount(input: string): number | null {
  const expression = input.normalize('NFKC').trim()
  if (!/^\d+(?:\s*\+\s*\d+)*$/.test(expression)) return null
  const sum = expression.split('+').reduce((total, term) => total + Number(term), 0)
  return Number.isSafeInteger(sum) ? sum : null
}

function splitShares(
  amount: number,
  ids: string[],
  payerId: string,
  rounding: Rounding,
  discounts: Record<string, number> = {},
): Record<string, number> {
  if (!ids.length || amount <= 0) return {}
  const share = Math.round(roundedShare(amount / ids.length, rounding))
  const shares: Record<string, number> = Object.fromEntries(ids.map(id => [id, share]))
  shares[payerId] = (shares[payerId] ?? 0) + amount - share * ids.length
  if (ids.length === 1) return shares

  for (const [targetId, rawDiscount] of Object.entries(discounts)) {
    if (!ids.includes(targetId)) continue
    const discount = Math.max(0, Math.min(Math.floor(rawDiscount), shares[targetId]))
    if (!discount) continue
    shares[targetId] -= discount
    const others = ids.filter(id => id !== targetId).sort((a, b) => Number(b === payerId) - Number(a === payerId))
    const each = Math.floor(discount / others.length)
    let remainder = discount % others.length
    for (const id of others) {
      shares[id] += each
      if (remainder > 0) {
        shares[id]++
        remainder--
      }
    }
  }
  return shares
}

export function breakdownRemaining(expense: Expense) {
  const breakdownTotal = (expense.breakdowns ?? []).reduce((sum, item) => sum + item.amount, 0)
  return expense.amount - breakdownTotal
}

export function taxExcluded(item: Breakdown) {
  if (item.netAmount !== undefined) return item.netAmount
  return item.taxRate ? Math.ceil(item.amount * 100 / (100 + item.taxRate)) : item.amount
}

function expenseShares(e: Expense, rounding: Rounding) {
  const shares = splitShares(breakdownRemaining(e), e.participantIds, e.payerId, rounding, e.discounts)
  for (const item of e.breakdowns ?? []) {
    const itemShares = splitShares(item.amount, item.participantIds, e.payerId, rounding)
    for (const [id, value] of Object.entries(itemShares)) shares[id] = (shares[id] ?? 0) + value
  }
  return shares
}

export function calculateAccounts(participants: Participant[], expenses: Expense[], rounding: Rounding) {
  const accounts = new Map(participants.map(p => [p.id, { paid: 0, burden: 0 }]))
  let total = 0
  for (const expense of expenses) {
    total += expense.amount
    const payer = accounts.get(expense.payerId)
    if (payer) payer.paid += expense.amount
    const shares = expenseShares(expense, rounding)
    for (const [id, share] of Object.entries(shares)) {
      const account = accounts.get(id)
      if (account) account.burden += share
    }
  }

  const results = participants.map(p => {
    const { paid, burden } = accounts.get(p.id)!
    return { ...p, paid, burden: Math.round(burden), balance: Math.round(paid - burden) }
  })
  return { results, total }
}
