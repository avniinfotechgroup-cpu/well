const mongoose = require('mongoose');
require('dotenv').config();

const Well = require('../models/Well');
const { INDIA_BOUNDARIES } = require('../utils/constants');

async function verifyIndiaOnlyWells() {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    const wells = await Well.find({ wellName: { $regex: /^AUTO-INDIA-/ } })
      .select('wellName state district latitude longitude geoLocation')
      .lean();

    const outside = wells.filter((w) => {
      const lat = Number(w.latitude ?? w.geoLocation?.coordinates?.[1]);
      const lng = Number(w.longitude ?? w.geoLocation?.coordinates?.[0]);
      return !(
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= INDIA_BOUNDARIES.MIN_LATITUDE &&
        lat <= INDIA_BOUNDARIES.MAX_LATITUDE &&
        lng >= INDIA_BOUNDARIES.MIN_LONGITUDE &&
        lng <= INDIA_BOUNDARIES.MAX_LONGITUDE
      );
    });

    console.log(`AUTO-INDIA wells checked: ${wells.length}`);
    console.log(`Outside India boundary: ${outside.length}`);

    if (outside.length > 0) {
      console.log('Outside entries:');
      outside.forEach((w) => {
        const lat = Number(w.latitude ?? w.geoLocation?.coordinates?.[1]);
        const lng = Number(w.longitude ?? w.geoLocation?.coordinates?.[0]);
        console.log(`- ${w.wellName} | ${w.state}, ${w.district} | ${lat}, ${lng}`);
      });
      process.exitCode = 1;
    }
  } catch (error) {
    console.error('Verification failed:', error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
}

verifyIndiaOnlyWells();
