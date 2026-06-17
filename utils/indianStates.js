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
];

const STATE_ALIASES = {
  'andaman and nicobar': 'ANDAMAN AND NICOBAR ISLANDS',
  'andaman nicobar islands': 'ANDAMAN AND NICOBAR ISLANDS',
  'andaman nicobar': 'ANDAMAN AND NICOBAR ISLANDS',
  'orissa': 'ODISHA',
  'nct of delhi': 'DELHI',
  'new delhi': 'DELHI',
  'delhi ncr': 'DELHI',
  'dadra and nagar haveli': 'DADRA AND NAGAR HAVELI AND DAMAN AND DIU',
  'daman and diu': 'DADRA AND NAGAR HAVELI AND DAMAN AND DIU',
  'dadra nagar haveli and daman diu': 'DADRA AND NAGAR HAVELI AND DAMAN AND DIU',
  'jammu kashmir': 'JAMMU AND KASHMIR',
  'jammu & kashmir': 'JAMMU AND KASHMIR',
  'pondicherry': 'PUDUCHERRY',
  'uttaranchal': 'UTTARAKHAND',
  'chattisgarh': 'CHHATTISGARH',
  'chhatisgarh': 'CHHATTISGARH',
  'utter pradesh': 'UTTAR PRADESH',
  'tamilnadu': 'TAMIL NADU',
  'westbengal': 'WEST BENGAL',
};

const INDIAN_STATES_SET = new Set(INDIAN_STATES_AND_UTS);
const CANONICAL_LOOKUP = new Map();
const VARIANTS_BY_CANONICAL = new Map();

const normalizeStateKey = (value) => String(value || '')
  .toLowerCase()
  .replace(/[()]/g, ' ')
  .replace(/\./g, '')
  .replace(/\s+/g, ' ')
  .trim();

INDIAN_STATES_AND_UTS.forEach((canonical) => {
  CANONICAL_LOOKUP.set(normalizeStateKey(canonical), canonical);
  VARIANTS_BY_CANONICAL.set(canonical, [canonical]);
});

Object.entries(STATE_ALIASES).forEach(([alias, canonical]) => {
  CANONICAL_LOOKUP.set(alias, canonical);
  const variants = VARIANTS_BY_CANONICAL.get(canonical) || [canonical];
  const aliasUpper = alias.toUpperCase().replace(/\s+/g, ' ');
  if (!variants.includes(aliasUpper)) variants.push(aliasUpper);
  VARIANTS_BY_CANONICAL.set(canonical, variants);
});

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const stateRegexQuery = (state) => ({
  $regex: `^\\s*${escapeRegex(String(state || '').trim())}\\s*$`,
  $options: 'i',
});

const canonicalizeState = (value) => {
  const key = normalizeStateKey(value);
  if (!key) return null;
  if (CANONICAL_LOOKUP.has(key)) return CANONICAL_LOOKUP.get(key);

  const upper = String(value || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (INDIAN_STATES_SET.has(upper)) return upper;
  return null;
};

const normalizeStateName = (state) => (
  canonicalizeState(state) || String(state || '').trim().toUpperCase()
);

const getDisplayStateName = (value) => {
  const canonical = canonicalizeState(value) || String(value || '').trim().toUpperCase();
  if (!canonical) return '';
  return canonical
    .split(' ')
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(' ');
};

const getStandardStateOptions = () => INDIAN_STATES_AND_UTS
  .map((canonical) => ({
    key: canonical,
    label: getDisplayStateName(canonical),
    value: canonical,
  }))
  .sort((left, right) => left.label.localeCompare(right.label, 'en-IN'));

const statesMatch = (left, right) => {
  const leftCanonical = canonicalizeState(left);
  const rightCanonical = canonicalizeState(right);
  if (!leftCanonical || !rightCanonical) return false;
  return leftCanonical === rightCanonical;
};

const getStateVariants = (value) => {
  const canonical = canonicalizeState(value) || normalizeStateName(value);
  const variants = VARIANTS_BY_CANONICAL.get(canonical) || [canonical];
  return [...new Set(variants.map((item) => String(item || '').trim()).filter(Boolean))];
};

const buildMongoStateMatch = (fieldName, value) => {
  const variants = getStateVariants(value);
  if (!variants.length) return null;
  if (variants.length === 1) {
    return { [fieldName]: stateRegexQuery(variants[0]) };
  }
  return {
    $or: variants.map((variant) => ({ [fieldName]: stateRegexQuery(variant) })),
  };
};

const buildUserStateFilter = (role, value) => {
  const stateMatch = buildMongoStateMatch('state', value);
  if (!stateMatch) return null;

  if (role === 'student') {
    const aicteMatch = buildMongoStateMatch('aicteProfile.student_state', value);
    return { $or: [stateMatch, aicteMatch].filter(Boolean) };
  }

  return stateMatch;
};

const dedupeStatesFromRaw = (rawValues = []) => {
  const canonicalSet = new Set();
  rawValues.forEach((value) => {
    const canonical = canonicalizeState(value);
    if (canonical) canonicalSet.add(canonical);
  });
  return getStandardStateOptions().filter((option) => canonicalSet.has(option.key));
};

const mergeRowsByCanonicalState = (rows = []) => {
  const merged = new Map();

  rows.forEach((row) => {
    const canonical = canonicalizeState(row.state) || normalizeStateName(row.state);
    if (!canonical) return;

    if (!merged.has(canonical)) {
      merged.set(canonical, {
        stateKey: canonical,
        state: getDisplayStateName(canonical),
        totalWells: 0,
        approvedWells: 0,
        pendingWells: 0,
        rejectedWells: 0,
      });
    }

    const target = merged.get(canonical);
    target.totalWells += Number(row.totalWells) || 0;
    target.approvedWells += Number(row.approvedWells) || 0;
    target.pendingWells += Number(row.pendingWells) || 0;
    target.rejectedWells += Number(row.rejectedWells) || 0;
  });

  return Array.from(merged.values())
    .map((row) => ({
      ...row,
      approvalRate: row.totalWells > 0 ? (row.approvedWells / row.totalWells) * 100 : 0,
    }))
    .sort((left, right) => right.totalWells - left.totalWells);
};

module.exports = {
  INDIAN_STATES_AND_UTS,
  buildMongoStateMatch,
  buildUserStateFilter,
  canonicalizeState,
  dedupeStatesFromRaw,
  getDisplayStateName,
  getStandardStateOptions,
  getStateVariants,
  mergeRowsByCanonicalState,
  normalizeStateKey,
  normalizeStateName,
  stateRegexQuery,
  statesMatch,
};
