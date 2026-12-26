type Balance = { id: string; balance: number }
type Settlement = { from: string; to: string; amount: number }

const exactLimit = 18

// A group of k people with zero net balance needs at most k - 1 transfers.
// Maximize the number of such groups by counting zero sums along an ordering.
function balancedGroups(people: Balance[]): Balance[][] {
  const size = 1 << people.length
  const sums = new Float64Array(size)
  const groupCounts = new Uint8Array(size)
  const lastMember = new Uint8Array(size)

  for (let mask = 1; mask < size; mask++) {
    const firstBit = mask & -mask
    sums[mask] = sums[mask ^ firstBit] + people[31 - Math.clz32(firstBit)].balance
    let best = -1
    for (let bits = mask; bits; bits &= bits - 1) {
      const bit = bits & -bits
      const count = groupCounts[mask ^ bit]
      if (count > best) {
        best = count
        lastMember[mask] = 31 - Math.clz32(bit)
      }
    }
    groupCounts[mask] = best + (sums[mask] === 0 ? 1 : 0)
  }

  const groups: Balance[][] = []
  let group: Balance[] = []
  for (let mask = size - 1; mask;) {
    const index = lastMember[mask]
    group.push(people[index])
    mask ^= 1 << index
    if (sums[mask] === 0) {
      groups.push(group.reverse())
      group = []
    }
  }
  return groups
}

function settleGroup(people: Balance[]): Settlement[] {
  const byAmount = (a: Balance, b: Balance) => Math.abs(b.balance) - Math.abs(a.balance)
  const creditors = people.filter(p => p.balance > 0).sort(byAmount)
  const debtors = people.filter(p => p.balance < 0).sort(byAmount)
  const transfers: Settlement[] = []
  let i = 0
  let j = 0
  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i]
    const creditor = creditors[j]
    const amount = Math.min(-debtor.balance, creditor.balance)
    transfers.push({ from: debtor.id, to: creditor.id, amount })
    debtor.balance += amount
    creditor.balance -= amount
    if (debtor.balance === 0) i++
    if (creditor.balance === 0) j++
  }
  return transfers
}

export function calculateSettlements(results: Balance[]) {
  // Work on copies so the displayed balances stay intact.
  const remaining = results.filter(p => p.balance !== 0).map(({ id, balance }) => ({ id, balance }))
  const groups: Balance[][] = []

  // An exact opposite pair can always form its own group in an optimal solution.
  for (let i = 0; i < remaining.length; i++) {
    const match = remaining.findIndex((p, j) => j > i && p.balance === -remaining[i].balance)
    if (match < 0) continue
    groups.push([remaining[i], remaining[match]])
    remaining.splice(match, 1)
    remaining.splice(i, 1)
    i--
  }

  // For large groups, look for triples before running the bounded subset search.
  const isOptimal = remaining.length <= exactLimit
  for (let i = 0; remaining.length > exactLimit && i < remaining.length; i++) {
    const seen = new Map<number, number>()
    for (let j = i + 1; j < remaining.length; j++) {
      const match = seen.get(-remaining[i].balance - remaining[j].balance)
      if (match === undefined) {
        seen.set(remaining[j].balance, j)
        continue
      }
      groups.push([remaining[i], remaining[match], remaining[j]])
      remaining.splice(j, 1)
      remaining.splice(match, 1)
      remaining.splice(i, 1)
      i--
      break
    }
  }

  if (remaining.length <= exactLimit) groups.push(...balancedGroups(remaining))
  else groups.push(remaining)
  return { transfers: groups.flatMap(settleGroup), isOptimal }
}
