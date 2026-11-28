const express = require('express');
const { getBucket } = require('../config/db');
const { fetchImageWithFallback } = require('../utils/imageHandler');
const mongoose = require('mongoose');

const router = express.Router();

// @route   GET /api/images/proxy?url=...
// @desc    Proxy an external image to bypass CORS or bot/hotlink blocks
router.get('/proxy', async (req, res) => {
    try {
        const { url } = req.query;
        if (!url || typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
            return res.status(400).json({ message: 'Valid HTTP(S) URL is required' });
        }

        const response = await fetchImageWithFallback(url);

        if (!response.ok) {
            return res.status(response.status).json({ message: `Failed to fetch external image (${response.status})` });
        }

        const contentType = response.headers.get('content-type') || '';
        if (!contentType.startsWith('image/')) {
            return res.status(502).json({ message: `Invalid image content-type: ${contentType}` });
        }

        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        res.set('Content-Type', contentType.split(';')[0].trim());
        res.set('Content-Length', String(buffer.length));
        res.set('Cache-Control', 'public, max-age=86400');
        res.set('Cross-Origin-Resource-Policy', 'cross-origin');
        res.send(buffer);
    } catch (error) {
        console.error('Proxy error:', error.message);
        if (!res.headersSent) {
            res.status(502).json({ message: 'Image proxy failed' });
        }
    }
});

// @route   GET /api/images/:id
// @desc    Get image from GridFS by ID
router.get('/:id', async (req, res) => {
    try {
        const bucket = getBucket();
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(404).json({ message: 'Image not found' });
        }
        const id = new mongoose.Types.ObjectId(req.params.id);

        const files = await bucket.find({ _id: id }).toArray();
        if (!files || files.length === 0) {
            return res.status(404).json({ message: 'Image not found' });
        }

        res.set('Content-Type', files[0].contentType || 'image/jpeg');
        res.set('Content-Length', String(files[0].length));
        res.set('Cache-Control', 'public, max-age=31536000'); // Cache locally for 1 year
        res.set('Cross-Origin-Resource-Policy', 'cross-origin');

        const downloadStream = bucket.openDownloadStream(id);

        req.on('close', () => {
            if (!downloadStream.destroyed) {
                downloadStream.destroy();
            }
        });

        downloadStream.on('error', () => {
            if (!res.headersSent) {
                res.status(404).json({ message: 'Error retrieving image' });
            } else {
                res.end();
            }
        });

        downloadStream.pipe(res);
    } catch (error) {
        if (error.kind === 'ObjectId') {
            return res.status(404).json({ message: 'Image not found' });
        }
        if (!res.headersSent) {
            res.status(500).json({ message: 'Server error' });
        }
    }
});

module.exports = router;
