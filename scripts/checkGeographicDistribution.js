require('dotenv').config();
const mongoose = require('mongoose');
const dashboardService = require('../services/dashboardService');

(async () => {
  await mongoose.connect(process.env.MONGODB_URI);
  const geographic = await dashboardService.getGeographicDistribution();
  const bihar = geographic.states.find((row) => String(row.state).toLowerCase() === 'bihar');

  console.log(JSON.stringify({
    totals: geographic.totals,
    stateCount: geographic.states.length,
    districtCount: geographic.districts.length,
    bihar,
    topStates: geographic.states.slice(0, 5),
  }, null, 2));

  await mongoose.disconnect();
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
