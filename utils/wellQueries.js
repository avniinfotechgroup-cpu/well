const buildApprovedWellsCountPipeline = (studentIds = []) => {
  const studentIdStrings = [...new Set(
    (Array.isArray(studentIds) ? studentIds : [])
      .map((id) => String(id || '').trim())
      .filter(Boolean)
  )];

  if (studentIdStrings.length === 0) {
    return [];
  }

  return [
    { $match: { mentorApprovalStatus: 'approved' } },
    { $addFields: { studentIdKey: { $toString: '$studentId' } } },
    { $match: { studentIdKey: { $in: studentIdStrings } } },
    { $group: { _id: '$studentIdKey', approvedWellsCount: { $sum: 1 } } },
  ];
};

const buildApprovedWellsCountByMentorPipeline = (mentorIds = []) => {
  const mentorIdStrings = [...new Set(
    (Array.isArray(mentorIds) ? mentorIds : [])
      .map((id) => String(id || '').trim())
      .filter(Boolean)
  )];

  if (mentorIdStrings.length === 0) {
    return [];
  }

  return [
    { $match: { mentorApprovalStatus: 'approved' } },
    { $addFields: { mentorIdKey: { $toString: '$mentorId' } } },
    { $match: { mentorIdKey: { $in: mentorIdStrings } } },
    { $group: { _id: '$mentorIdKey', approvedWellsCount: { $sum: 1 } } },
  ];
};

const buildStudentIdLookupMatch = (studentIdExpr = '$$studentId') => ({
  $expr: {
    $eq: [{ $toString: '$studentId' }, { $toString: studentIdExpr }],
  },
});

const mapApprovedWellsCounts = (rows = []) => new Map(
  rows.map((row) => [String(row._id), Number(row.approvedWellsCount) || 0])
);

module.exports = {
  buildApprovedWellsCountPipeline,
  buildApprovedWellsCountByMentorPipeline,
  buildStudentIdLookupMatch,
  mapApprovedWellsCounts,
};
