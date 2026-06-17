const mongoose = require('mongoose');
require('dotenv').config();

async function fixDummyWellImages() {
  await mongoose.connect(process.env.MONGODB_URI);
  const Well = require('../models/Well');

  const imgSets = [
    [
      '/uploads/wells/temp/images/1772062242882-gehbc6.jpeg',
      '/uploads/wells/temp/images/1772062242883-1mrc5z.jpeg',
      '/uploads/wells/temp/images/1772062242883-7cdvx2.jpeg'
    ],
    [
      '/uploads/wells/temp/images/1772062322477-jecjw7.jpeg',
      '/uploads/wells/temp/images/1772062322478-k1nsnn.jpeg',
      '/uploads/wells/temp/images/1772062322478-x9ni8w.jpeg'
    ],
    [
      '/uploads/wells/temp/images/1772062685147-audjnd.jpeg',
      '/uploads/wells/temp/images/1772062685147-bqjb0j.jpeg',
      '/uploads/wells/temp/images/1772062685147-yssgqg.jpeg'
    ],
  ];

  const wells = await Well.find({}).lean();
  let count = 0;
  for (let i = 0; i < wells.length; i++) {
    const w = wells[i];
    // Check if images have bare filenames (no leading / or http)
    if (w.images && w.images.length > 0 && !w.images[0].startsWith('/') && !w.images[0].startsWith('http')) {
      const imgs = imgSets[count % imgSets.length];
      await Well.findByIdAndUpdate(w._id, { images: imgs }, { runValidators: false });
      console.log(`Updated well ${w._id}: ${w.images[0]} -> ${imgs[0]}`);
      count++;
    }
  }
  console.log(`Done. Updated ${count} wells.`);
  mongoose.disconnect();
}

fixDummyWellImages().catch(e => { console.error(e.message); process.exit(1); });
