require('dotenv').config();
const mongoose = require('mongoose');
const dataIntegrityService = require('../services/dataIntegrityService');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const report = await dataIntegrityService.getReport();
  console.log(JSON.stringify({
    summary: report.summary,
    sample: report.orphanWellStudents.slice(0, 3),
  }, null, 2));
  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
