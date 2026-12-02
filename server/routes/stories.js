const express = require('express');
const Story = require('../models/Story');
const ReadingProgress = require('../models/ReadingProgress');
const Review = require('../models/Review');
const Recommendation = require('../models/Recommendation');
const auth = require('../middleware/auth');
const upload = require('../middleware/upload');
const { uploadToGridFS, deleteFromGridFS, saveExternalImage } = require('../utils/imageHandler');
const { fetchOpenLibraryWork } = require('./openlibrary');

const router = express.Router();

// @route   POST /api/stories
// @desc    Create a new story
router.post('/', [auth, upload.single('coverImage')], async (req, res) => {
    try {
        const { title, description, type, genres, author, status, totalChapters, contentRating, year } = req.body;

        let coverImageUrl = req.body.coverImage; // Allow string URL fallback
        if (req.file) {
            const imageId = await uploadToGridFS(req.file.buffer, req.file);
            coverImageUrl = `/api/images/${imageId}`;
        } else if (coverImageUrl && coverImageUrl.startsWith('http')) {
            // Save external image locally
            const imageId = await saveExternalImage(coverImageUrl);
            if (imageId) {
                coverImageUrl = `/api/images/${imageId}`;
            }
        }

        const story = new Story({
            title,
            coverImage: coverImageUrl,
            description,
            type,
            genres,
            author,
            status,
            totalChapters,
            contentRating: contentRating || 'safe',
            year: year || null,
            addedBy: req.user._id,
            coverSource: coverImageUrl ? 'user' : 'none',
            synopsisSource: description ? 'user' : 'none',
            metadataSource: 'user',
        });

        await story.save();
        await story.populate('addedBy', 'username avatar');

        res.status(201).json(story);
    } catch (error) {
        if (error.name === 'ValidationError') {
            const messages = Object.values(error.errors).map((e) => e.message);
            return res.status(400).json({ message: messages.join(', ') });
        }
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   POST /api/stories/sync-popularity
// @desc    Recalculate popularity for all stories (Utility/Admin only)
router.post('/sync-popularity', auth, async (req, res) => {
    try {
        const stories = await Story.find({});
        const results = [];

        for (const story of stories) {
            await story.calculatePopularity();
            results.push({ id: story._id, title: story.title, score: story.popularityScore });
        }

        res.json({ message: `Synced ${stories.length} stories`, results });
    } catch (error) {
        console.error('Sync Error:', error);
        res.status(500).json({ message: 'Sync failed' });
    }
});

// @route   GET /api/stories
// @desc    Get all stories (with pagination, search, filters)
router.get('/', auth, async (req, res) => {
    try {
        const { page = 1, limit = 20, search, type, genre, contentRating, sort = '-createdAt' } = req.query;

        const query = {};

        if (search) {
            query.$or = [
                { title: { $regex: search, $options: 'i' } },
                { author: { $regex: search, $options: 'i' } },
            ];
        }
        if (type) query.type = type;
        if (req.query.mangadexId) query.mangadexId = req.query.mangadexId;
        if (req.query.anilistId) query.anilistId = Number(req.query.anilistId);
        if (req.query.tmdbId) query.tmdbId = Number(req.query.tmdbId);
        if (genre) {
            const genreArray = genre.split(',');
            query.genres = { $all: genreArray };
        }
        if (contentRating) {
            const ratingArray = contentRating.split(',');
            query.contentRating = { $in: ratingArray };
        }

        const sortOption = sort === 'popularity' ? '-popularityScore' : sort;
        const stories = await Story.find(query)
            .sort(sortOption)
            .limit(parseInt(limit))
            .skip((parseInt(page) - 1) * parseInt(limit))
            .populate('addedBy', 'username avatar');

        const total = await Story.countDocuments(query);

        res.json({
            stories,
            totalPages: Math.ceil(total / parseInt(limit)),
            currentPage: parseInt(page),
            total,
        });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   GET /api/stories/:id
// @desc    Get a single story
router.get('/:id', auth, async (req, res) => {
    try {
        const story = await Story.findById(req.params.id).populate('addedBy', 'username avatar');

        if (!story) {
            return res.status(404).json({ message: 'Story not found' });
        }

        // Lazy-populate seasons list from TMDB for existing Series missing seasons[]
        if (
            story.type === 'Series' &&
            story.tmdbId &&
            (!Array.isArray(story.seasons) || story.seasons.length === 0)
        ) {
            try {
                const { fetchTmdbDetail } = require('./tmdb');
                const detail = await fetchTmdbDetail('tv', story.tmdbId);
                if (detail && Array.isArray(detail.seasons) && detail.seasons.length > 0) {
                    story.seasons = detail.seasons;
                    if (detail.totalSeasons && !story.totalSeasons) {
                        story.totalSeasons = detail.totalSeasons;
                    }
                    if (detail.totalChapters && !story.totalChapters) {
                        story.totalChapters = detail.totalChapters;
                    }
                    await story.save();
                }
            } catch (tmdbErr) {
                console.warn('Lazy TMDB seasons backfill skipped:', tmdbErr.message);
            }
        }

        // Increment views and popularity score (2 pts per view) - ONLY ONCE PER USER
        const userId = req.user._id.toString();
        const hasViewed = story.viewedBy?.some(id => id.toString() === userId);

        if (!hasViewed) {
            story.views += 1;
            if (!story.viewedBy) story.viewedBy = [];
            story.viewedBy.push(req.user._id);
            await story.calculatePopularity();
        }

        // Get user's progress for this story
        const progress = await ReadingProgress.findOne({
            user: req.user._id,
            story: story._id,
        });

        // Get reviews
        const reviews = await Review.find({ story: story._id })
            .populate('user', 'username avatar')
            .populate('replies.user', 'username avatar')
            .sort('-createdAt')
            .limit(10);

        // Check if recommended by current user
        const isRecommended = await Recommendation.exists({
            user: req.user._id,
            story: story._id,
        });

        // Get friends' progress for this story
        const friendsProgress = await ReadingProgress.find({
            user: { $in: req.user.friends },
            story: story._id,
            isPrivate: { $ne: true }, // Filter out private entries
        }).populate('user', 'username avatar');

        res.json({
            story,
            userProgress: progress,
            friendsProgress,
            reviews,
            isRecommended: !!isRecommended,
            likesCount: story.likes?.length || 0,
            dislikesCount: story.dislikes?.length || 0,
            isLiked: story.likes?.some(id => id.toString() === req.user._id.toString()),
            isDisliked: story.dislikes?.some(id => id.toString() === req.user._id.toString()),
        });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   PUT /api/stories/:id
// @desc    Update a story
router.put('/:id', [auth, upload.single('coverImage')], async (req, res) => {
    try {
        const story = await Story.findById(req.params.id);
        if (!story) return res.status(404).json({ message: 'Story not found' });

        // Only the creator or admin can update
        if (story.addedBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Not authorized to update this story' });
        }
        const { title, description, type, genres, author, status, totalChapters } = req.body;

        let coverImageUrl = req.body.coverImage;
        if (req.file) {
            // Delete old cover if it was a GridFS ID
            if (story.coverImage && story.coverImage.includes('/api/images/')) {
                const oldId = story.coverImage.split('/').pop();
                await deleteFromGridFS(oldId);
            }

            const imageId = await uploadToGridFS(req.file.buffer, req.file);
            coverImageUrl = `/api/images/${imageId}`;
        } else if (coverImageUrl && coverImageUrl.startsWith('http') && coverImageUrl !== story.coverImage) {
            // New external image URL - download it locally
            const imageId = await saveExternalImage(coverImageUrl);
            if (imageId) {
                // Delete old local cover if it exists
                if (story.coverImage && story.coverImage.includes('/api/images/')) {
                    const oldId = story.coverImage.split('/').pop();
                    await deleteFromGridFS(oldId);
                }
                coverImageUrl = `/api/images/${imageId}`;
            }
        }

        if (title) story.title = title;
        if (coverImageUrl !== undefined) {
            story.coverImage = coverImageUrl;
            story.coverSource = coverImageUrl ? 'user' : 'none';
        }
        if (description !== undefined) {
            story.description = description;
            story.synopsisSource = description ? 'user' : 'none';
        }
        if (type) story.type = type;
        if (genres) story.genres = genres;
        if (author) story.author = author;
        if (status) story.status = status;
        if (totalChapters !== undefined) story.totalChapters = totalChapters;
        if (req.body.contentRating !== undefined) story.contentRating = req.body.contentRating;
        if (req.body.year !== undefined) story.year = req.body.year;
        if (req.body.anilistId !== undefined) story.anilistId = req.body.anilistId;
        if (req.body.mangadexId !== undefined) story.mangadexId = req.body.mangadexId;

        await story.save();
        await story.populate('addedBy', 'username avatar');

        res.json(story);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   POST /api/stories/:id/like
// @desc    Toggle like for a story
router.post('/:id/like', auth, async (req, res) => {
    try {
        const story = await Story.findById(req.params.id);
        if (!story) return res.status(404).json({ message: 'Story not found' });

        const userId = req.user._id.toString();
        const isLiked = story.likes.some(id => id.toString() === userId);
        const isDisliked = story.dislikes.some(id => id.toString() === userId);

        if (isLiked) {
            story.likes = story.likes.filter((id) => id.toString() !== userId);
        } else {
            story.likes.push(req.user._id);
            // If it was disliked, remove it
            if (isDisliked) {
                story.dislikes = story.dislikes.filter((id) => id.toString() !== userId);
            }
        }

        await story.calculatePopularity();
        res.json({ isLiked: !isLiked, isDisliked: false, likesCount: story.likes.length, dislikesCount: story.dislikes.length });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   POST /api/stories/:id/dislike
// @desc    Toggle dislike for a story
router.post('/:id/dislike', auth, async (req, res) => {
    try {
        const story = await Story.findById(req.params.id);
        if (!story) return res.status(404).json({ message: 'Story not found' });

        const userId = req.user._id.toString();
        const isLiked = story.likes.some(id => id.toString() === userId);
        const isDisliked = story.dislikes.some(id => id.toString() === userId);

        if (isDisliked) {
            story.dislikes = story.dislikes.filter((id) => id.toString() !== userId);
        } else {
            story.dislikes.push(req.user._id);
            // If it was liked, remove it
            if (isLiked) {
                story.likes = story.likes.filter((id) => id.toString() !== userId);
            }
        }

        await story.calculatePopularity();
        res.json({ isLiked: false, isDisliked: !isDisliked, likesCount: story.likes.length, dislikesCount: story.dislikes.length });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   DELETE /api/stories/:id
// @desc    Delete a story (only creator)
router.delete('/:id', auth, async (req, res) => {
    try {
        const story = await Story.findById(req.params.id);
        if (!story) return res.status(404).json({ message: 'Story not found' });

        if (story.addedBy.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Not authorized to delete this story' });
        }

        // Clean up related data
        await ReadingProgress.deleteMany({ story: story._id });
        await Review.deleteMany({ story: story._id });
        await story.deleteOne();

        res.json({ message: 'Story deleted' });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});
// @route   POST /api/stories/clone-mangadex
// @desc    Clone a manga from MangaDex into local DB (or update if exists)
router.post('/clone-mangadex', auth, async (req, res) => {
    try {
        const { mangadexId, title, description, coverImage, author, status, totalChapters, genres, year, contentRating } = req.body;

        if (!mangadexId || !title) {
            return res.status(400).json({ message: 'mangadexId and title are required' });
        }

        // Map MangaDex status to our status format
        const statusMap = { ongoing: 'Ongoing', completed: 'Completed', hiatus: 'Hiatus', cancelled: 'Cancelled' };
        const mappedStatus = statusMap[status] || 'Ongoing';

        // Check if already exists
        let story = await Story.findOne({ mangadexId });

        if (story) {
            // Update fields that may have changed
            let updated = false;
            if (totalChapters && totalChapters !== story.totalChapters) {
                story.totalChapters = totalChapters;
                updated = true;
            }
            if (mappedStatus !== story.status) {
                story.status = mappedStatus;
                updated = true;
            }
            if (coverImage && coverImage.startsWith('http')) {
                // New remote URL provided - download and replace
                const imageId = await saveExternalImage(coverImage);
                if (imageId) {
                    // Cleanup old local image if it exists
                    if (story.coverImage && story.coverImage.startsWith('/api/images/')) {
                        const oldId = story.coverImage.split('/').pop();
                        await deleteFromGridFS(oldId);
                    }
                    story.coverImage = `/api/images/${imageId}`;
                    updated = true;
                }
            }
            if (description && description !== story.description) {
                story.description = description;
                updated = true;
            }
            if (updated) await story.save();

            return res.json({ story, created: false, updated });
        }

        // Save external image locally for new story
        let localCover = coverImage;
        if (coverImage && coverImage.startsWith('http')) {
            const imageId = await saveExternalImage(coverImage);
            if (imageId) {
                localCover = `/api/images/${imageId}`;
            }
        }

        // Create new
        story = new Story({
            title,
            coverImage: localCover || '',
            description: description || '',
            type: 'Manga',
            genres: genres || [],
            author: author || 'Unknown',
            status: mappedStatus,
            totalChapters: totalChapters ? Number.parseInt(totalChapters, 10) : null,
            addedBy: req.user._id,
            mangadexId,
            year: year || null,
            contentRating: contentRating || 'safe',
            coverSource: localCover ? 'mangadex' : 'none',
            synopsisSource: description ? 'mangadex' : 'none',
            metadataSource: 'mangadex',
        });

        await story.save();
        res.status(201).json({ story, created: true, updated: false });
    } catch (error) {
        console.error('Clone MangaDex error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   POST /api/stories/clone-anilist
// @desc    Clone a media from AniList into local DB
router.post('/clone-anilist', auth, async (req, res) => {
    try {
        const { anilistId, title, author, description, coverImage, type, genres, status, totalChapters, year, averageRating } = req.body;

        if (!anilistId || !title) {
            return res.status(400).json({ message: 'anilistId and title are required' });
        }

        // Check if already exists
        let story = await Story.findOne({ anilistId });

        if (story) {
            // Update fields
            let updated = false;
            if (totalChapters && totalChapters !== story.totalChapters) {
                story.totalChapters = totalChapters;
                updated = true;
            }
            if (status && status !== story.status) {
                story.status = status;
                updated = true;
            }
            if (coverImage && coverImage.startsWith('http')) {
                // New remote URL provided - download and replace
                const imageId = await saveExternalImage(coverImage);
                if (imageId) {
                    // Cleanup old local image if it exists
                    if (story.coverImage && story.coverImage.startsWith('/api/images/')) {
                        const oldId = story.coverImage.split('/').pop();
                        await deleteFromGridFS(oldId);
                    }
                    story.coverImage = `/api/images/${imageId}`;
                    updated = true;
                }
            }
            if (author && author !== 'Unknown Author' && story.author === 'Unknown Author') {
                story.author = author;
                updated = true;
            } else if (author && author !== 'Unknown Author' && story.author !== author) {
                story.author = author;
                updated = true;
            }
            if (updated) await story.save();
            return res.json({ story, created: false, updated });
        }

        // Save external image locally for new story
        let localCover = coverImage;
        if (coverImage && coverImage.startsWith('http')) {
            const imageId = await saveExternalImage(coverImage);
            if (imageId) {
                localCover = `/api/images/${imageId}`;
            }
        }

        // Create new
        story = new Story({
            title,
            coverImage: localCover || '',
            description: description || '',
            type: type || 'Manga',
            genres: genres || [],
            author: author || 'Unknown Author',
            status: status || 'Ongoing',
            totalChapters: totalChapters ? Number.parseInt(totalChapters, 10) : null,
            addedBy: req.user._id,
            anilistId: parseInt(anilistId, 10),
            year: year || null,
            coverSource: localCover ? 'anilist' : 'none',
            synopsisSource: description ? 'anilist' : 'none',
            metadataSource: 'anilist',
        });

        await story.save();
        res.status(201).json({ story, created: true, updated: false });
    } catch (error) {
        console.error('Clone AniList error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   POST /api/stories/clone-tmdb
// @desc    Clone a Movie or Series from TMDB into local DB
router.post('/clone-tmdb', auth, async (req, res) => {
    try {
        const {
            tmdbId,
            title,
            author,
            description,
            coverImage,
            type,
            genres,
            status,
            totalChapters,
            totalSeasons,
            year,
            contentRating,
        } = req.body;

        if (!tmdbId || !title) {
            return res.status(400).json({ message: 'tmdbId and title are required' });
        }

        const storyType = type === 'Series' ? 'Series' : 'Movie';

        // Enrich with full TMDB detail (director/creator, seasons, episodes) if search payload lacked them
        let resolvedAuthor = author;
        let resolvedChapters = totalChapters;
        let resolvedSeasons = totalSeasons;
        let resolvedSeasonList = Array.isArray(req.body.seasons) ? req.body.seasons : [];
        let resolvedStatus = status;
        let resolvedGenres = genres;
        let resolvedDescription = description;
        let resolvedCover = coverImage;

        const needsEnrichment =
            !resolvedAuthor ||
            resolvedAuthor === 'Unknown' ||
            (storyType === 'Series' && (!resolvedSeasons || !resolvedChapters || resolvedSeasonList.length === 0));

        if (needsEnrichment) {
            try {
                const { fetchTmdbDetail } = require('./tmdb');
                const detail = await fetchTmdbDetail(storyType === 'Series' ? 'tv' : 'movie', tmdbId);
                if (detail) {
                    if ((!resolvedAuthor || resolvedAuthor === 'Unknown') && detail.author && detail.author !== 'Unknown') {
                        resolvedAuthor = detail.author;
                    }
                    if (!resolvedChapters && detail.totalChapters) resolvedChapters = detail.totalChapters;
                    if (!resolvedSeasons && detail.totalSeasons) resolvedSeasons = detail.totalSeasons;
                    if (resolvedSeasonList.length === 0 && Array.isArray(detail.seasons) && detail.seasons.length > 0) {
                        resolvedSeasonList = detail.seasons;
                    }
                    if (detail.status) resolvedStatus = detail.status;
                    if ((!resolvedGenres || resolvedGenres.length === 0) && detail.genres?.length) resolvedGenres = detail.genres;
                    if (!resolvedDescription && detail.description) resolvedDescription = detail.description;
                    if (!resolvedCover && detail.coverUrl) resolvedCover = detail.coverUrl;
                }
            } catch (enrichErr) {
                console.warn('TMDB enrichment fallback skipped:', enrichErr.message);
            }
        }

        let story = await Story.findOne({ tmdbId: parseInt(tmdbId, 10), type: storyType });

        if (story) {
            let updated = false;
            if ((!story.author || story.author === 'Unknown') && resolvedAuthor && resolvedAuthor !== 'Unknown') {
                story.author = resolvedAuthor;
                updated = true;
            }
            if (resolvedChapters && resolvedChapters !== story.totalChapters) {
                story.totalChapters = resolvedChapters;
                updated = true;
            }
            if (resolvedSeasons && resolvedSeasons !== story.totalSeasons) {
                story.totalSeasons = resolvedSeasons;
                updated = true;
            }
            if (resolvedSeasonList.length > 0 && (!Array.isArray(story.seasons) || story.seasons.length !== resolvedSeasonList.length)) {
                story.seasons = resolvedSeasonList;
                updated = true;
            }
            if (resolvedStatus && resolvedStatus !== story.status) {
                story.status = resolvedStatus;
                updated = true;
            }
            if (resolvedCover && resolvedCover.startsWith('http') && !story.coverImage.startsWith('/api/images/')) {
                const imageId = await saveExternalImage(resolvedCover);
                if (imageId) {
                    story.coverImage = `/api/images/${imageId}`;
                    updated = true;
                }
            }
            if (updated) await story.save();
            return res.json({ story, created: false, updated });
        }

        let localCover = resolvedCover;
        if (resolvedCover && resolvedCover.startsWith('http')) {
            const imageId = await saveExternalImage(resolvedCover);
            if (imageId) {
                localCover = `/api/images/${imageId}`;
            }
        }

        story = new Story({
            title,
            coverImage: localCover || '',
            description: resolvedDescription || '',
            type: storyType,
            genres: resolvedGenres || [],
            author: resolvedAuthor || 'Unknown',
            status: resolvedStatus || (storyType === 'Movie' ? 'Completed' : 'Ongoing'),
            totalChapters: resolvedChapters ? Number.parseInt(resolvedChapters, 10) : null,
            totalSeasons: resolvedSeasons ? Number.parseInt(resolvedSeasons, 10) : null,
            seasons: storyType === 'Series' ? resolvedSeasonList : [],
            addedBy: req.user._id,
            tmdbId: parseInt(tmdbId, 10),
            year: year || null,
            contentRating: contentRating || 'safe',
            coverSource: localCover ? 'tmdb' : 'none',
            synopsisSource: resolvedDescription ? 'tmdb' : 'none',
            metadataSource: 'tmdb',
        });

        await story.save();
        res.status(201).json({ story, created: true, updated: false });
    } catch (error) {
        console.error('Clone TMDB error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   POST /api/stories/clone-openlibrary
// @desc    Clone a Book from Open Library (CC0) into local DB
router.post('/clone-openlibrary', auth, async (req, res) => {
    try {
        const {
            openLibraryId,
            title,
            description,
            coverImage,
            author,
            genres,
            totalChapters,
            year,
        } = req.body;

        if (!openLibraryId || !title) {
            return res.status(400).json({ message: 'openLibraryId and title are required' });
        }

        let story = await Story.findOne({ openLibraryId: String(openLibraryId) });
        if (story) {
            return res.json({ story, created: false, updated: false });
        }

        let resolvedDescription = description || '';
        let resolvedCover = coverImage || '';
        let resolvedGenres = genres || [];

        if (!resolvedDescription || !resolvedCover) {
            try {
                const work = await fetchOpenLibraryWork(openLibraryId);
                if (work) {
                    if (!resolvedDescription && work.description) resolvedDescription = work.description;
                    if (!resolvedCover && work.coverUrl) resolvedCover = work.coverUrl;
                    if (resolvedGenres.length === 0 && work.genres?.length) resolvedGenres = work.genres;
                }
            } catch (olErr) {
                console.warn('Open Library work enrichment skipped:', olErr.message);
            }
        }

        let localCover = resolvedCover;
        if (resolvedCover && resolvedCover.startsWith('http')) {
            const imageId = await saveExternalImage(resolvedCover);
            if (imageId) {
                localCover = `/api/images/${imageId}`;
            }
        }

        story = new Story({
            title,
            coverImage: localCover || '',
            description: resolvedDescription || '',
            type: 'Book',
            genres: resolvedGenres,
            author: author || 'Unknown',
            status: 'Completed',
            totalChapters: totalChapters ? Number.parseInt(totalChapters, 10) : null,
            addedBy: req.user._id,
            openLibraryId: String(openLibraryId),
            year: year || null,
            coverSource: localCover ? 'openlibrary' : 'none',
            synopsisSource: resolvedDescription ? 'openlibrary' : 'none',
            metadataSource: 'openlibrary',
        });

        await story.save();
        res.status(201).json({ story, created: true, updated: false });
    } catch (error) {
        console.error('Clone Open Library error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;
