const User = require('../models/User');

const DEV_USERS = [
  {
    name: 'Admin User',
    email: 'admin@test.com',
    password: 'password123',
    role: 'admin',
    institutionId: 'INST001',
    isActive: true,
  },
  {
    name: 'Super Admin',
    email: 'superadmin@test.com',
    password: 'password123',
    role: 'superadmin',
    institutionId: 'INST001',
    isActive: true,
  },
  {
    name: 'Sarah Mentor',
    email: 'mentor@test.com',
    password: 'password123',
    role: 'mentor',
    institutionId: 'INST001',
    isActive: true,
  },
];

async function seedDevUsersIfEmpty() {
  if (process.env.NODE_ENV === 'production') return;

  for (const userData of DEV_USERS) {
    const exists = await User.findOne({ email: userData.email }).select('_id');
    if (exists) continue;

    await User.create(userData);
    console.log(`🌱 Seeded local dev account: ${userData.email} / password123`);
  }
}

module.exports = seedDevUsersIfEmpty;
