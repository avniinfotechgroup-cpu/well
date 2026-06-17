const AICTE_PREFIX_PATTERN = /^AICTE[-_]?/i;

const normalizeInstitutionId = (value) => String(value || '').trim().replace(AICTE_PREFIX_PATTERN, '');

const compactInstitutionId = (value) => normalizeInstitutionId(value);

const institutionIdVariants = (value) => {
  const rawValue = String(value || '').trim();
  const normalizedValue = normalizeInstitutionId(rawValue);

  return [...new Set([
    rawValue,
    normalizedValue,
    rawValue ? `AICTE-${normalizedValue}` : '',
  ].filter(Boolean))];
};

const collectInstitutionIdVariants = (...values) => {
  const variants = new Set();

  values.forEach((value) => {
    institutionIdVariants(value).forEach((item) => variants.add(String(item)));
  });

  return [...variants];
};

const normalizeInstitutionName = (value) => String(value || '')
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9\s]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const institutionIdsMatch = (left, right) => normalizeInstitutionId(left) === normalizeInstitutionId(right);

const institutionNamesMatch = (left, right) => {
  const leftName = normalizeInstitutionName(left);
  const rightName = normalizeInstitutionName(right);

  if (!leftName || !rightName) {
    return false;
  }

  if (leftName === rightName) {
    return true;
  }

  const shorterLength = Math.min(leftName.length, rightName.length);
  if (shorterLength >= 12 && (leftName.startsWith(rightName) || rightName.startsWith(leftName))) {
    return true;
  }

  return false;
};

const getInstitutionIdVariantsForUser = (user = {}) => collectInstitutionIdVariants(
  user.institutionId,
  user.pid,
  user.inst_pid,
  user.institute_id,
);

const usersInstitutionsMatch = (leftUser = {}, rightUser = {}) => {
  const leftVariants = getInstitutionIdVariantsForUser(leftUser);
  const rightVariants = getInstitutionIdVariantsForUser(rightUser);

  const pidMatch = leftVariants.some((left) => rightVariants.some((right) => institutionIdsMatch(left, right)));
  if (pidMatch) {
    return true;
  }

  return institutionNamesMatch(leftUser.institutionName, rightUser.institutionName);
};

const getInstitutionMatchReason = (leftUser = {}, rightUser = {}) => {
  const leftVariants = getInstitutionIdVariantsForUser(leftUser);
  const rightVariants = getInstitutionIdVariantsForUser(rightUser);

  if (leftVariants.some((left) => rightVariants.some((right) => institutionIdsMatch(left, right)))) {
    return 'pid';
  }

  if (institutionNamesMatch(leftUser.institutionName, rightUser.institutionName)) {
    return 'name';
  }

  return null;
};

const buildInstitutionMatchConditions = (user = {}) => {
  const idVariants = getInstitutionIdVariantsForUser(user);
  const conditions = [];

  if (idVariants.length > 0) {
    conditions.push({ institutionId: { $in: idVariants } });
    conditions.push({ pid: { $in: idVariants } });
  }

  const nameRegex = buildInstitutionNameRegex(user.institutionName);
  if (nameRegex) {
    conditions.push({ institutionName: nameRegex });
  }

  return conditions;
};

const INSTITUTION_MATCH_FIELDS = 'institutionId institutionName pid';

const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildInstitutionNameRegex = (institutionName) => {
  const normalized = normalizeInstitutionName(institutionName);
  const words = normalized.split(' ').filter((word) => word.length > 2);

  if (words.length < 2) {
    return null;
  }

  const pattern = words.slice(0, Math.min(4, words.length)).map(escapeRegex).join('.*');
  return new RegExp(pattern, 'i');
};

module.exports = {
  INSTITUTION_MATCH_FIELDS,
  buildInstitutionMatchConditions,
  buildInstitutionNameRegex,
  collectInstitutionIdVariants,
  compactInstitutionId,
  getInstitutionIdVariantsForUser,
  getInstitutionMatchReason,
  institutionIdVariants,
  institutionIdsMatch,
  institutionNamesMatch,
  normalizeInstitutionId,
  normalizeInstitutionName,
  usersInstitutionsMatch,
};