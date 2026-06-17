const express = require('express');
const router = express.Router();

// Cache for state data (5 minutes)
let stateDataCache = null;
let cacheTimestamp = 0;
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

/**
 * @route   GET /api/public/state-stats
 * @desc    Get state-wise well statistics for public map
 * @access  Public (no auth required)
 */
router.get('/state-stats', async (req, res) => {
  try {
    const mongoose = require('mongoose');
    const Well = require('../models/Well');

    // Check cache first
    const now = Date.now();
    if (stateDataCache && (now - cacheTimestamp) < CACHE_DURATION) {
      return res.json({
        success: true,
        data: stateDataCache,
        cached: true,
        timestamp: cacheTimestamp
      });
    }

    // Aggregate state-wise data
    const stateStats = await Well.aggregate([
      {
        $group: {
          _id: '$state',
          totalWells: { $sum: 1 },
          pendingWells: {
            $sum: {
              $cond: [
                { $eq: ['$mentorApprovalStatus', 'pending'] },
                1,
                0
              ]
            }
          },
          approvedWells: {
            $sum: {
              $cond: [
                { $eq: ['$mentorApprovalStatus', 'approved'] },
                1,
                0
              ]
            }
          }
        }
      },
      { $sort: { totalWells: -1 } }
    ]);

    // Transform data
    const transformedData = stateStats.map(stat => ({
      state: stat._id || 'Unknown',
      totalWells: stat.totalWells,
      pendingWells: stat.pendingWells,
      approvedWells: stat.approvedWells
    }));

    // Get totals
    const totals = transformedData.reduce((acc, item) => ({
      total: acc.total + item.totalWells,
      pending: acc.pending + item.pendingWells,
      approved: acc.approved + item.approvedWells
    }), { total: 0, pending: 0, approved: 0 });

    // Update cache
    stateDataCache = transformedData;
    cacheTimestamp = now;

    return res.json({
      success: true,
      data: transformedData,
      totals,
      cached: false,
      timestamp: now
    });

  } catch (error) {
    console.error('Error fetching state stats:', error);
    return res.status(500).json({
      success: false,
      error: 'Failed to fetch state statistics'
    });
  }
});

/**
 * @route   GET /api/public/health
 * @desc    Health check for public API
 * @access  Public
 */
router.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'public-api' });
});

module.exports = router;