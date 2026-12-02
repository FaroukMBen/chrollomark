const express = require('express');
const auth = require('../middleware/auth');
const Story = require('../models/Story');

const router = express.Router();

const OPENLIBRARY_BASE = 'https://openlibrary.org';
const USER_AGENT = 'ChrolloMark/4.0 (https://chrollomark.vercel.app)';

function normalizeOlid(rawKey) {
    if (!rawKey) return '';
    return String(rawKey).replace(/^\/works\//, '').replace(/[^a-zA-Z0-9_-]/g, '');
}

function cleanDescription(desc) {
    if (!desc) return '';
    const raw = typeof desc === 'string' ? desc : desc.value || '';
    return String(raw).trim();
}

async function fetchOpenLibraryWork(olid) {
    const cleanId = normalizeOlid(olid);
    if (!cleanId) return null;

    const res = await fetch(`${OPENLIBRARY_BASE}/works/${cleanId}.json`, {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = await res.json();

    const coverId = Array.isArray(data.covers) ? data.covers.find((c) => Number(c) > 0) : null;
    return {
        id: cleanId,
        openLibraryId: cleanId,
        title: data.title || 'Untitled',
        description: cleanDescription(data.description),
        coverUrl: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` : '',
        genres: Array.isArray(data.subjects) ? data.subjects.slice(0, 6) : [],
        type: 'Book',
    };
}

// @route   GET /api/openlibrary/books
// @desc    Search Open Library CC0 books catalog
router.get('/books', auth, async (req, res) => {
    try {
        const q = String(req.query.q || '').trim();
        const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
        const limit = 20;

        const params = new URLSearchParams({
            q: q || 'subject:fantasy',
            page: String(page),
            limit: String(limit),
            fields: 'key,title,author_name,first_publish_year,cover_i,subject,number_of_pages_median',
        });
        if (!q) {
            params.set('sort', 'editions');
        }

        const olRes = await fetch(`${OPENLIBRARY_BASE}/search.json?${params.toString()}`, {
            headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
            signal: AbortSignal.timeout(9000),
        });

        if (!olRes.ok) {
            return res.status(502).json({ message: 'Failed to query Open Library' });
        }

        const data = await olRes.json();
        const docs = data.docs || [];
        const olids = docs.map((d) => normalizeOlid(d.key)).filter(Boolean);

        const existing = olids.length
            ? await Story.find({ openLibraryId: { $in: olids } }).select('_id openLibraryId').lean()
            : [];
        const existingMap = new Map(existing.map((s) => [s.openLibraryId, String(s._id)]));

        const results = docs
            .map((doc) => {
                const olid = normalizeOlid(doc.key);
                if (!olid) return null;
                const chrollomarkId = existingMap.get(olid) || null;
                return {
                    id: olid,
                    openLibraryId: olid,
                    title: doc.title || 'Untitled',
                    author: Array.isArray(doc.author_name) && doc.author_name[0] ? doc.author_name[0] : 'Unknown',
                    year: doc.first_publish_year || null,
                    coverUrl: doc.cover_i ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg` : '',
                    genres: Array.isArray(doc.subject) ? doc.subject.slice(0, 5) : [],
                    totalChapters: doc.number_of_pages_median || null,
                    type: 'Book',
                    status: 'Completed',
                    inDatabase: Boolean(chrollomarkId),
                    chrollomarkId,
                };
            })
            .filter(Boolean);

        const total = Number(data.numFound || results.length);
        res.json({
            results,
            pageInfo: {
                total,
                currentPage: page,
                hasNextPage: page * limit < total,
            },
        });
    } catch (error) {
        console.error('Open Library search error:', error.message);
        res.status(500).json({ message: 'Failed to search Open Library' });
    }
});

// @route   GET /api/openlibrary/work/:id
// @desc    Get Open Library book details
router.get('/work/:id', auth, async (req, res) => {
    try {
        const work = await fetchOpenLibraryWork(req.params.id);
        if (!work) return res.status(404).json({ message: 'Book not found' });

        const existing = await Story.findOne({ openLibraryId: work.openLibraryId }).select('_id').lean();
        res.json({
            ...work,
            inDatabase: Boolean(existing),
            chrollomarkId: existing ? String(existing._id) : null,
        });
    } catch (error) {
        console.error('Open Library work error:', error.message);
        res.status(500).json({ message: 'Failed to fetch book details' });
    }
});

module.exports = router;
module.exports.fetchOpenLibraryWork = fetchOpenLibraryWork;
