const { BUSINESS_RULES } = require('./constants');

const getPayableStudentWells = (approvedWellsCount) => Math.min(
  Math.max(0, Number(approvedWellsCount) || 0),
  BUSINESS_RULES.MAX_WELLS_PER_STUDENT
);

const getStudentEligibleHonorarium = (approvedWellsCount) => (
  getPayableStudentWells(approvedWellsCount) * BUSINESS_RULES.STUDENT_HONORARIUM
);

const getMentorEligibleBatches = (supervisedStudentCount) => Math.floor(
  Math.max(0, Number(supervisedStudentCount) || 0) / BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR
);

const resolveApprovedWellCount = (studentId, approvedByStudentId) => {
  const key = String(studentId);
  if (!approvedByStudentId) return 0;
  if (approvedByStudentId instanceof Map) return Number(approvedByStudentId.get(key) || 0);
  if (typeof approvedByStudentId.get === 'function') return Number(approvedByStudentId.get(key) || 0);
  return Number(approvedByStudentId[key] || 0);
};

const countStudentsWithApprovedWells = (studentIds, approvedByStudentId) => (
  (Array.isArray(studentIds) ? studentIds : []).filter(
    (studentId) => resolveApprovedWellCount(studentId, approvedByStudentId) > 0
  ).length
);

const getMentorEligibleBatchesFromVerifiedStudents = (assignedStudentIds, approvedByStudentId) => {
  const assignedCount = Array.isArray(assignedStudentIds) ? assignedStudentIds.length : 0;
  if (assignedCount < BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR) return 0;

  const verifiedStudentCount = countStudentsWithApprovedWells(assignedStudentIds, approvedByStudentId);
  return Math.floor(verifiedStudentCount / BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR);
};

const getMentorEligibleHonorariumFromVerifiedStudents = (assignedStudentIds, approvedByStudentId) => (
  getMentorEligibleBatchesFromVerifiedStudents(assignedStudentIds, approvedByStudentId)
    * BUSINESS_RULES.MENTOR_HONORARIUM
);

const getMentorBatchProgress = (assignedStudentIds, approvedByStudentId) => {
  const assignedStudentsCount = Array.isArray(assignedStudentIds) ? assignedStudentIds.length : 0;
  const verifiedStudentsCount = countStudentsWithApprovedWells(assignedStudentIds, approvedByStudentId);
  const requiredStudentsForBatch = BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR;

  return {
    assignedStudentsCount,
    verifiedStudentsCount,
    requiredStudentsForBatch,
    studentsRemainingForBatch: Math.max(0, requiredStudentsForBatch - verifiedStudentsCount),
    isBatchReady: assignedStudentsCount >= requiredStudentsForBatch
      && verifiedStudentsCount >= requiredStudentsForBatch,
  };
};

const getMentorEligibleHonorarium = (supervisedStudentCount) => (
  getMentorEligibleBatches(supervisedStudentCount) * BUSINESS_RULES.MENTOR_HONORARIUM
);

const buildHonorariumStatus = ({
  eligibleAmount = 0,
  processedAmount = 0,
  paidAmount = 0,
  settledAmount = null,
  transactionsCount = 0,
  batchesCount = 0,
} = {}) => {
  const eligible = Math.max(0, Number(eligibleAmount) || 0);
  const processedOnly = Math.max(0, Number(processedAmount) || 0);
  const paid = Math.max(0, Number(paidAmount) || 0);
  const settled = settledAmount !== null && settledAmount !== undefined
    ? Math.max(0, Number(settledAmount) || 0)
    : Math.max(processedOnly, paid);
  const cappedSettled = Math.min(settled, eligible);
  const pending = Math.max(0, eligible - cappedSettled);

  return {
    eligibleHonorariumAmount: eligible,
    totalHonorariumEarned: eligible,
    pendingHonorariumAmount: pending,
    processedHonorariumAmount: processedOnly,
    paidHonorariumAmount: paid,
    settledHonorariumAmount: cappedSettled,
    honorariumTransactionsCount: Math.max(0, Number(transactionsCount) || 0),
    honorariumBatchesCount: Math.max(0, Number(batchesCount) || 0),
  };
};

const getHonorariumAggregationGroupFields = () => ({
  totalHonorariumEarned: { $sum: '$amount' },
  honorariumTransactionsCount: { $sum: 1 },
  settledHonorariumAmount: {
    $sum: {
      $cond: [
        {
          $or: [
            { $ne: ['$processedAt', null] },
            { $ne: ['$paidAt', null] },
          ],
        },
        '$amount',
        0,
      ],
    },
  },
  processedHonorariumAmount: {
    $sum: {
      $cond: [
        {
          $and: [
            { $ne: ['$processedAt', null] },
            { $eq: ['$paidAt', null] },
          ],
        },
        '$amount',
        0,
      ],
    },
  },
  paidHonorariumAmount: {
    $sum: {
      $cond: [{ $ne: ['$paidAt', null] }, '$amount', 0],
    },
  },
  pendingHonorariumAmount: {
    $sum: {
      $cond: [
        {
          $and: [
            { $eq: ['$processedAt', null] },
            { $eq: ['$paidAt', null] },
          ],
        },
        '$amount',
        0,
      ],
    },
  },
  pendingHonorariumCount: {
    $sum: {
      $cond: [
        {
          $and: [
            { $eq: ['$processedAt', null] },
            { $eq: ['$paidAt', null] },
          ],
        },
        1,
        0,
      ],
    },
  },
  processedHonorariumCount: {
    $sum: {
      $cond: [{ $ne: ['$processedAt', null] }, 1, 0],
    },
  },
  paidHonorariumCount: {
    $sum: {
      $cond: [{ $ne: ['$paidAt', null] }, 1, 0],
    },
  },
});

const getMentorHonorariumAggregationGroupFields = () => ({
  ...getHonorariumAggregationGroupFields(),
  honorariumBatchesCount: { $sum: 1 },
});

module.exports = {
  buildHonorariumStatus,
  countStudentsWithApprovedWells,
  getHonorariumAggregationGroupFields,
  getMentorBatchProgress,
  getMentorEligibleBatches,
  getMentorEligibleBatchesFromVerifiedStudents,
  getMentorEligibleHonorarium,
  getMentorEligibleHonorariumFromVerifiedStudents,
  getMentorHonorariumAggregationGroupFields,
  getPayableStudentWells,
  getStudentEligibleHonorarium,
};
