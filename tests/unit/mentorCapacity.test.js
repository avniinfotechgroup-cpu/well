jest.mock('../../models/User', () => ({
  find: jest.fn(),
  findOne: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  updateMany: jest.fn(),
}));

jest.mock('../../utils/cache', () => ({
  cache: {
    invalidateDashboard: jest.fn(),
  },
}));

const User = require('../../models/User');
const assignmentService = require('../../services/assignmentService');
const { BUSINESS_RULES } = require('../../utils/constants');

const makeStudent = (id) => ({
  _id: id,
  name: `Student ${id}`,
  email: `${id}@test.com`,
});

const makeMentor = (id, assignedCount) => ({
  _id: id,
  name: `Mentor ${id}`,
  email: `${id}@test.com`,
  assignedStudents: Array.from({ length: assignedCount }, (_, index) => `${id}-${index}`),
});

describe('mentor student capacity', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(assignmentService, 'shuffleArray').mockImplementation((students) => students);
  });

  afterEach(() => {
    assignmentService.shuffleArray.mockRestore();
  });

  test('uses a maximum capacity of 10 students per mentor', () => {
    expect(BUSINESS_RULES.MAX_STUDENTS_PER_MENTOR).toBe(10);
  });

  test('auto assignment respects each mentor remaining capacity', async () => {
    const students = [makeStudent('s1'), makeStudent('s2'), makeStudent('s3')];
    const mentors = [makeMentor('m1', 8), makeMentor('m2', 9)];

    User.find.mockResolvedValueOnce(students).mockResolvedValueOnce(mentors);
    User.findByIdAndUpdate.mockResolvedValue({});
    User.updateMany.mockResolvedValue({});

    const result = await assignmentService.createRandomBunches('institution-1');

    expect(result.assignments).toHaveLength(2);
    expect(result.assignments[0].students).toHaveLength(2);
    expect(result.assignments[1].students).toHaveLength(1);
    expect(User.findByIdAndUpdate).toHaveBeenNthCalledWith(
      1,
      'm1',
      { $addToSet: { assignedStudents: { $each: ['s1', 's2'] } } }
    );
    expect(User.findByIdAndUpdate).toHaveBeenNthCalledWith(
      2,
      'm2',
      { $addToSet: { assignedStudents: { $each: ['s3'] } } }
    );
  });

  test('rejects before writing when available capacity is insufficient', async () => {
    const students = [makeStudent('s1'), makeStudent('s2'), makeStudent('s3'), makeStudent('s4')];
    const mentors = [makeMentor('m1', 8), makeMentor('m2', 9)];

    User.find.mockResolvedValueOnce(students).mockResolvedValueOnce(mentors);

    await expect(assignmentService.createRandomBunches('institution-1'))
      .rejects
      .toThrow('Insufficient mentor capacity: 4 unassigned students but only 3 slots available');

    expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(User.updateMany).not.toHaveBeenCalled();
  });

  test('manual assignment rejects a mentor who already has 10 students', async () => {
    const student = {
      ...makeStudent('s1'),
      institutionId: 'institution-1',
      mentorId: null,
      isActive: true,
    };
    const mentor = {
      ...makeMentor('m1', 10),
      institutionId: 'institution-1',
      isActive: true,
    };

    User.findOne.mockReturnValueOnce({
      select: jest.fn().mockResolvedValue(student),
    });
    User.findOne.mockReturnValueOnce({
      select: jest.fn().mockResolvedValue(mentor),
    });

    await expect(assignmentService.assignStudentToMentorManually('s1', 'm1'))
      .rejects
      .toThrow('Mentor can only have maximum 10 students');

    expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  test('bulk assignment stops assigning once a mentor reaches 10 students', async () => {
    const assignSpy = jest.spyOn(assignmentService, 'assignStudentToMentorManually')
      .mockResolvedValueOnce({ studentId: 's1', mentorId: 'm1', changed: true })
      .mockRejectedValueOnce(new Error('Mentor can only have maximum 10 students'));

    const result = await assignmentService.assignStudentsToMentorsBulk([
      { studentId: 's1', mentorId: 'm1' },
      { studentId: 's2', mentorId: 'm1' },
    ]);

    expect(result.totalSuccessful).toBe(1);
    expect(result.totalFailed).toBe(1);
    expect(result.failed[0].error).toBe('Mentor can only have maximum 10 students');

    assignSpy.mockRestore();
  });
});
