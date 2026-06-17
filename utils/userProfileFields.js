const pickFirstValue = (...values) => {
  for (const value of values) {
    const text = String(value ?? '').trim();
    if (text) return text;
  }
  return '';
};

const resolveStudentContact = (user = {}) => pickFirstValue(
  user.phone,
  user.student_contact,
  user.profile?.phone,
  user.aicteProfile?.student_contact,
  user.aicteProfile?.student_mobile,
  user.aicteProfile?.mobile,
  user.aicteProfile?.phone,
);

const resolveStudentCity = (user = {}) => pickFirstValue(
  user.city,
  user.aicteProfile?.student_city,
  user.aicteProfile?.institute_location,
);

const resolveStudentState = (user = {}) => pickFirstValue(
  user.state,
  user.aicteProfile?.student_state,
);

const extractAicteStudentContact = (studentData = {}) => pickFirstValue(
  studentData.student_contact,
  studentData.student_mobile,
  studentData.mobile,
  studentData.phone,
  studentData.contact_number,
  studentData.student_phone,
  studentData.contact,
);

module.exports = {
  pickFirstValue,
  resolveStudentContact,
  resolveStudentCity,
  resolveStudentState,
  extractAicteStudentContact,
};
