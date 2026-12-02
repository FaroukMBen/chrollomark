const express = require('express');
const auth = require('../middleware/auth');
const ContentReport = require('../models/ContentReport');

const router = express.Router();

// @route   POST /api/reports
// @desc    Submit a report for a story (media), review, reply, or user
router.post('/', auth, async (req, res) => {
    try {
        const { targetType, targetId, parentId, targetLabel, reason, details } = req.body;

        if (!targetType || !targetId || !reason) {
            return res.status(400).json({ message: 'targetType, targetId, and reason are required' });
        }

        if (targetType === 'user' && String(targetId) === String(req.user._id)) {
            return res.status(400).json({ message: 'You cannot report yourself' });
        }

        const existingPending = await ContentReport.findOne({
            reporter: req.user._id,
            targetType,
            targetId: String(targetId),
            status: 'pending',
        });

        if (existingPending) {
            return res.status(409).json({ message: 'You already have an active report for this item.' });
        }

        const report = new ContentReport({
            reporter: req.user._id,
            targetType,
            targetId: String(targetId),
            parentId: parentId ? String(parentId) : null,
            targetLabel: targetLabel ? String(targetLabel).slice(0, 200) : '',
            reason,
            details: details ? String(details).trim().slice(0, 1000) : '',
        });

        await report.save();
        res.status(201).json({ message: 'Report submitted. Thank you for helping keep ChrolloMark safe.', report });
    } catch (error) {
        console.error('Create report error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   GET /api/reports/admin
// @desc    Get all content reports (admin only)
router.get('/admin', auth, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Admin access required' });
        }

        const filter = {};
        if (req.query.status && req.query.status !== 'all') filter.status = req.query.status;
        if (req.query.targetType && req.query.targetType !== 'all') filter.targetType = req.query.targetType;

        const reports = await ContentReport.find(filter)
            .populate('reporter', 'username avatar')
            .populate('resolvedBy', 'username')
            .sort({ createdAt: -1 })
            .limit(100);

        res.json(reports);
    } catch (error) {
        console.error('Admin get reports error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   PUT /api/reports/admin/:id
// @desc    Update report status (admin only)
router.put('/admin/:id', auth, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Admin access required' });
        }

        const { status } = req.body;
        if (!['pending', 'reviewed', 'resolved', 'dismissed'].includes(status)) {
            return res.status(400).json({ message: 'Invalid status' });
        }

        const report = await ContentReport.findByIdAndUpdate(
            req.params.id,
            { status, resolvedBy: req.user._id },
            { new: true }
        )
            .populate('reporter', 'username avatar')
            .populate('resolvedBy', 'username');

        if (!report) return res.status(404).json({ message: 'Report not found' });
        res.json(report);
    } catch (error) {
        console.error('Admin update report error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   DELETE /api/reports/admin/:id
// @desc    Delete report (admin only)
router.delete('/admin/:id', auth, async (req, res) => {
    try {
        if (req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Admin access required' });
        }
        await ContentReport.findByIdAndDelete(req.params.id);
        res.json({ message: 'Report deleted' });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;
