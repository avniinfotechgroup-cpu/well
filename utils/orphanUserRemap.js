const mongoose = require('mongoose');
const User = require('../models/User');
const Well = require('../models/Well');
const { usersInstitutionsMatch } = require('./institutionId');

const buildIdEmailMapFromMongo = async () => {
  const users = await User.find({ email: { $exists: true, $nin: [null, ''] } })
    .select('_id email')
    .lean();

  return new Map(
    users.map((user) => [String(user._id), String(user.email).trim().toLowerCase()])
  );
};

const buildMentorRemap = async (mentorIds = []) => {
  const uniqueIds = [...new Set(mentorIds.map((id) => String(id || '')).filter(Boolean))];
  if (!uniqueIds.length) return new Map();

  const mentors = await User.find({ role: 'mentor' })
    .select('_id email name institutionId institutionName pid assignedStudents')
    .lean();
  const mentorIdSet = new Set(mentors.map((mentor) => String(mentor._id)));
  const orphanIds = uniqueIds.filter((id) => !mentorIdSet.has(id));
  const remap = new Map();

  for (const oldId of orphanIds) {
    const studentIdRows = await Well.aggregate([
      { $addFields: { mentorIdKey: { $toString: '$mentorId' } } },
      { $match: { mentorIdKey: oldId } },
      { $group: { _id: { $toString: '$studentId' } } },
    ]);
    const studentIds = studentIdRows.map((row) => String(row._id)).filter(Boolean);
    if (!studentIds.length) continue;

    const students = await User.find({
      role: 'student',
      $expr: { $in: [{ $toString: '$_id' }, studentIds] },
    }).select('_id mentorId institutionId institutionName pid email').lean();

    const mentorVotes = new Map();
    students.forEach((student) => {
      const mentorId = student.mentorId ? String(student.mentorId) : '';
      if (mentorId && mentorIdSet.has(mentorId) && mentorId !== oldId) {
        mentorVotes.set(mentorId, (mentorVotes.get(mentorId) || 0) + 1);
      }
    });

    if (mentorVotes.size) {
      const [bestMentorId] = [...mentorVotes.entries()].sort((left, right) => right[1] - left[1])[0];
      remap.set(oldId, bestMentorId);
      continue;
    }

    const sampleStudent = students[0];
    if (!sampleStudent) continue;

    const institutionMentors = mentors.filter((mentor) => usersInstitutionsMatch(sampleStudent, mentor));
    if (!institutionMentors.length) continue;

    let bestMentor = institutionMentors[0];
    let bestScore = -1;
    const studentIdSet = new Set(students.map((student) => String(student._id)));

    institutionMentors.forEach((mentor) => {
      const assigned = new Set((mentor.assignedStudents || []).map(String));
      const overlap = [...studentIdSet].filter((studentId) => assigned.has(studentId)).length;
      const score = overlap || (mentorIdSet.has(String(mentor._id)) ? 1 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestMentor = mentor;
      }
    });

    if (bestMentor && String(bestMentor._id) !== oldId) {
      remap.set(oldId, String(bestMentor._id));
    }
  }

  return remap;
};

const buildStudentRemap = async (studentIds = []) => {
  const uniqueIds = [...new Set(studentIds.map((id) => String(id || '')).filter(Boolean))];
  if (!uniqueIds.length) return new Map();

  const students = await User.find({ role: 'student' })
    .select('_id email institutionId institutionName pid mentorId')
    .lean();
  const studentIdSet = new Set(students.map((student) => String(student._id)));
  const emailToStudentId = new Map(
    students.map((student) => [String(student.email).trim().toLowerCase(), String(student._id)])
  );
  const idEmailMap = await buildIdEmailMapFromMongo();
  const remap = new Map();

  for (const oldId of uniqueIds) {
    if (studentIdSet.has(oldId)) continue;

    const email = idEmailMap.get(oldId);
    if (email) {
      const currentId = emailToStudentId.get(email);
      if (currentId && currentId !== oldId) {
        remap.set(oldId, currentId);
      }
      continue;
    }

    const sampleWell = await Well.findOne({
      $expr: { $eq: [{ $toString: '$studentId' }, oldId] },
    }).select('mentorId').lean();
    if (!sampleWell?.mentorId) continue;

    const mentor = await User.findById(sampleWell.mentorId)
      .select('institutionId institutionName pid assignedStudents')
      .lean();
    if (!mentor) continue;

    const candidates = students.filter(
      (student) => String(student._id) !== oldId && usersInstitutionsMatch(student, mentor)
    );
    if (!candidates.length) continue;

    const assigned = new Set((mentor.assignedStudents || []).map(String));
    const assignedMatches = candidates.filter((student) => assigned.has(String(student._id)));
    if (assignedMatches.length === 1) {
      remap.set(oldId, String(assignedMatches[0]._id));
      continue;
    }

    if (candidates.length === 1) {
      remap.set(oldId, String(candidates[0]._id));
    }
  }

  return remap;
};

const resolveMentorsByIds = async (mentorIds = [], { role = 'mentor' } = {}) => {
  const uniqueIds = [...new Set(mentorIds.map((id) => String(id || '')).filter(Boolean))];
  const resolved = new Map();
  if (!uniqueIds.length) return resolved;

  const validObjectIds = uniqueIds.filter((id) => mongoose.Types.ObjectId.isValid(id));
  const directDocs = validObjectIds.length
    ? await User.find({ _id: { $in: validObjectIds }, role }).select('name email').lean()
    : [];

  directDocs.forEach((doc) => resolved.set(String(doc._id), doc));

  if (role !== 'mentor') return resolved;

  const remap = await buildMentorRemap(uniqueIds);
  const remappedIds = [...new Set([...remap.values()])].filter((id) => !resolved.has(id));
  if (remappedIds.length) {
    const remappedDocs = await User.find({ _id: { $in: remappedIds }, role }).select('name email').lean();
    const remappedById = new Map(remappedDocs.map((doc) => [String(doc._id), doc]));
    remap.forEach((newId, oldId) => {
      const doc = remappedById.get(String(newId));
      if (doc) resolved.set(String(oldId), doc);
    });
  }

  return resolved;
};

const pickMentorForStudentRecord = (student = {}, mentorMap = new Map()) => {
  const candidateIds = [
    student.resolvedMentorId,
    student.mentorId,
    ...(Array.isArray(student.wells) ? student.wells.map((well) => well.mentorId) : []),
  ]
    .filter(Boolean)
    .map(String);

  for (const mentorId of candidateIds) {
    const mentor = mentorMap.get(mentorId);
    if (mentor) {
      return {
        mentorId: String(mentor._id),
        mentorName: mentor.name || '',
        mentorEmail: mentor.email || '',
      };
    }
  }

  return { mentorId: null, mentorName: '', mentorEmail: '' };
};

module.exports = {
  buildIdEmailMapFromMongo,
  buildMentorRemap,
  buildStudentRemap,
  pickMentorForStudentRecord,
  resolveMentorsByIds,
};
