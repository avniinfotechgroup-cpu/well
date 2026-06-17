const INDIAN_STATES_AND_UTS = [
  'ANDAMAN AND NICOBAR ISLANDS',
  'ANDHRA PRADESH',
  'ARUNACHAL PRADESH',
  'ASSAM',
  'BIHAR',
  'CHANDIGARH',
  'CHHATTISGARH',
  'DADRA AND NAGAR HAVELI AND DAMAN AND DIU',
  'DELHI',
  'GOA',
  'GUJARAT',
  'HARYANA',
  'HIMACHAL PRADESH',
  'JAMMU AND KASHMIR',
  'JHARKHAND',
  'KARNATAKA',
  'KERALA',
  'LADAKH',
  'LAKSHADWEEP',
  'MADHYA PRADESH',
  'MAHARASHTRA',
  'MANIPUR',
  'MEGHALAYA',
  'MIZORAM',
  'NAGALAND',
  'ODISHA',
  'PUDUCHERRY',
  'PUNJAB',
  'RAJASTHAN',
  'SIKKIM',
  'TAMIL NADU',
  'TELANGANA',
  'TRIPURA',
  'UTTAR PRADESH',
  'UTTARAKHAND',
  'WEST BENGAL',
]

const STATE_ALIASES = {
  'andaman and nicobar': 'ANDAMAN AND NICOBAR ISLANDS',
  'andaman nicobar islands': 'ANDAMAN AND NICOBAR ISLANDS',
  'andaman nicobar': 'ANDAMAN AND NICOBAR ISLANDS',
  orissa: 'ODISHA',
  'nct of delhi': 'DELHI',
  'new delhi': 'DELHI',
  'delhi ncr': 'DELHI',
  'dadra and nagar haveli': 'DADRA AND NAGAR HAVELI AND DAMAN AND DIU',
  'daman and diu': 'DADRA AND NAGAR HAVELI AND DAMAN AND DIU',
  'dadra nagar haveli and daman diu': 'DADRA AND NAGAR HAVELI AND DAMAN AND DIU',
  'jammu kashmir': 'JAMMU AND KASHMIR',
  'jammu & kashmir': 'JAMMU AND KASHMIR',
  pondicherry: 'PUDUCHERRY',
  uttaranchal: 'UTTARAKHAND',
  chattisgarh: 'CHHATTISGARH',
  chhatisgarh: 'CHHATTISGARH',
  'utter pradesh': 'UTTAR PRADESH',
  tamilnadu: 'TAMIL NADU',
  westbengal: 'WEST BENGAL',
}

const INDIAN_STATES_SET = new Set(INDIAN_STATES_AND_UTS)
const CANONICAL_LOOKUP = new Map()

const normalizeStateKey = (value) => String(value || '')
  .toLowerCase()
  .replace(/[()]/g, ' ')
  .replace(/\./g, '')
  .replace(/\s+/g, ' ')
  .trim()

INDIAN_STATES_AND_UTS.forEach((canonical) => {
  CANONICAL_LOOKUP.set(normalizeStateKey(canonical), canonical)
})

Object.entries(STATE_ALIASES).forEach(([alias, canonical]) => {
  CANONICAL_LOOKUP.set(alias, canonical)
})

export const canonicalizeState = (value) => {
  const key = normalizeStateKey(value)
  if (!key) return null
  if (CANONICAL_LOOKUP.has(key)) return CANONICAL_LOOKUP.get(key)

  const upper = String(value || '').trim().toUpperCase().replace(/\s+/g, ' ')
  if (INDIAN_STATES_SET.has(upper)) return upper
  return null
}

export const getDisplayStateName = (value) => {
  const canonical = canonicalizeState(value) || String(value || '').trim().toUpperCase()
  if (!canonical) return ''
  return canonical
    .split(' ')
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(' ')
}

export const getStandardStateOptions = () => INDIAN_STATES_AND_UTS
  .map((canonical) => ({
    key: canonical,
    label: getDisplayStateName(canonical),
    value: canonical,
  }))
  .sort((left, right) => left.label.localeCompare(right.label, 'en-IN'))

export const statesMatch = (left, right) => {
  const leftCanonical = canonicalizeState(left)
  const rightCanonical = canonicalizeState(right)
  if (!leftCanonical || !rightCanonical) return false
  return leftCanonical === rightCanonical
}

export const mergeRowsByCanonicalState = (rows = []) => {
  const merged = new Map()

  rows.forEach((row) => {
    const canonical = canonicalizeState(row.state)
    if (!canonical) return

    if (!merged.has(canonical)) {
      merged.set(canonical, {
        stateKey: canonical,
        state: getDisplayStateName(canonical),
        totalWells: 0,
        approvedWells: 0,
        pendingWells: 0,
        rejectedWells: 0,
      })
    }

    const target = merged.get(canonical)
    target.totalWells += Number(row.totalWells) || 0
    target.approvedWells += Number(row.approvedWells) || 0
    target.pendingWells += Number(row.pendingWells) || 0
    target.rejectedWells += Number(row.rejectedWells) || 0
  })

  return Array.from(merged.values())
    .map((row) => ({
      ...row,
      approvalRate: row.totalWells > 0 ? (row.approvedWells / row.totalWells) * 100 : 0,
    }))
    .sort((left, right) => right.totalWells - left.totalWells)
}
