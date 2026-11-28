const express = require('express');
const ReadingProgress = require('../models/ReadingProgress');
const Story = require('../models/Story');
const auth = require('../middleware/auth');
const { emitToFriends } = require('../socket');

const router = express.Router();

// @route   POST /api/progress
// @desc    Add or update reading progress
router.post('/', auth, async (req, res) => {
    try {
        const { storyId, currentChapter, currentSeason, rewatchCount, currentMinute, status, notes, isFavorite, rating, isPrivate } = req.body;

        // Verify story exists
        const story = await Story.findById(storyId);
        if (!story) return res.status(404).json({ message: 'Story not found' });

        let progress = await ReadingProgress.findOne({
            user: req.user._id,
            story: storyId,
        });

        if (progress) {
            // Update existing
            if (currentChapter !== undefined) progress.currentChapter = currentChapter;
            if (currentSeason !== undefined) progress.currentSeason = currentSeason;
            if (rewatchCount !== undefined) progress.rewatchCount = Math.max(0, rewatchCount);
            if (currentMinute !== undefined) progress.currentMinute = Math.max(0, currentMinute);
            if (status) progress.status = status;
            if (notes !== undefined) progress.notes = notes;
            if (isFavorite !== undefined) progress.isFavorite = isFavorite;
            if (rating !== undefined) progress.rating = rating;
            if (isPrivate !== undefined) progress.isPrivate = isPrivate;
            progress.lastReadDate = Date.now();

            // Auto-set dates
            if (status === 'Reading' && !progress.startDate) {
                progress.startDate = Date.now();
            }
            if (status === 'Completed') {
                progress.completedDate = Date.now();
                if (story.type === 'Movie' && (!progress.rewatchCount || progress.rewatchCount === 0)) {
                    progress.rewatchCount = 1;
                }
            }
        } else {
            const maxOrderDoc = await ReadingProgress.findOne({ user: req.user._id })
                .sort('-preferenceOrder')
                .select('preferenceOrder');
            const nextOrder = maxOrderDoc ? (maxOrderDoc.preferenceOrder || 0) + 1 : 1;

            // Create new
            progress = new ReadingProgress({
                user: req.user._id,
                story: storyId,
                currentChapter: currentChapter || 0,
                currentSeason: currentSeason || 1,
                rewatchCount: rewatchCount || (story.type === 'Movie' && status === 'Completed' ? 1 : 0),
                currentMinute: currentMinute || 0,
                status: status || 'Plan to Read',
                notes,
                isFavorite,
                rating,
                isPrivate: isPrivate || false,
                startDate: status === 'Reading' ? Date.now() : null,
                completedDate: status === 'Completed' ? Date.now() : null,
                preferenceOrder: nextOrder,
            });

            // Increment readers count and popularity via centralized logic
            await story.calculatePopularity();
        }

        await progress.save();
        await progress.populate('story', 'title coverImage type totalChapters');

        // Emit socket update to friends (only if not private)
        if (!progress.isPrivate) {
            emitToFriends(req.user._id, 'progress_update', {
                userId: req.user._id,
                username: req.user.username,
                story: progress.story,
                currentChapter: progress.currentChapter,
                status: progress.status
            });
        }

        res.json(progress);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   GET /api/progress
// @desc    Get user's reading progress (all stories)
router.get('/', auth, async (req, res) => {
    try {
        const { status, sort = '-lastReadDate' } = req.query;
        const query = { user: req.user._id };

        if (status) query.status = status;
        if (req.query.favorite === 'true') query.isFavorite = true;

        const progress = await ReadingProgress.find(query)
            .sort(sort)
            .populate('story', 'title coverImage type totalChapters author status genres averageRating');

        res.json(progress);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   GET /api/progress/stats
// @desc    Get reading statistics
router.get('/stats', auth, async (req, res) => {
    try {
        const allProgress = await ReadingProgress.find({ user: req.user._id })
            .populate('story', 'genres type');

        const stats = {
            totalStories: allProgress.length,
            reading: allProgress.filter((p) => p.status === 'Reading').length,
            completed: allProgress.filter((p) => p.status === 'Completed').length,
            planToRead: allProgress.filter((p) => p.status === 'Plan to Read').length,
            onHold: allProgress.filter((p) => p.status === 'On Hold').length,
            dropped: allProgress.filter((p) => p.status === 'Dropped').length,
            totalChaptersRead: allProgress.reduce((sum, p) => sum + p.currentChapter, 0),
            favorites: allProgress.filter((p) => p.isFavorite).length,
            
            // Type breakdown
            mangaCount: allProgress.filter(p => !p.story || p.story.type === 'Manga').length,
            animeCount: allProgress.filter(p => p.story && p.story.type === 'Anime').length,
            movieCount: allProgress.filter(p => p.story && p.story.type === 'Movie').length,
            seriesCount: allProgress.filter(p => p.story && p.story.type === 'Series').length,
            
            // Genre breakdown
            genres: {}
        };

        allProgress.forEach(p => {
            if (p.story && p.story.genres) {
                p.story.genres.forEach(genre => {
                    stats.genres[genre] = (stats.genres[genre] || 0) + 1;
                });
            }
        });

        // Convert genres object to sorted array for easier FE charting
        stats.genreDistribution = Object.entries(stats.genres)
            .map(([name, count]) => ({ name, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 10); // Top 10 genres

        // Recent activity (last 7 days)
        const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        stats.readThisWeek = allProgress.filter(
            (p) => p.lastReadDate && p.lastReadDate >= weekAgo
        ).length;

        res.json(stats);
    } catch (error) {
        console.error('Stats error:', error);
        res.status(500).json({ message: 'Server error' });
    }
});


// @route   PUT /api/progress/:id/increment
// @desc    Quick increment chapter by 1
router.put('/:id/increment', auth, async (req, res) => {
    try {
        const progress = await ReadingProgress.findOne({
            _id: req.params.id,
            user: req.user._id,
        });

        if (!progress) return res.status(404).json({ message: 'Progress not found' });

        const story = await Story.findById(progress.story);
        if (!story) return res.status(404).json({ message: 'Story not found' });

        if (story.type === 'Movie') {
            progress.rewatchCount = (progress.rewatchCount || 0) + 1;
            progress.currentMinute = 0;
            progress.status = 'Completed';
            if (!progress.startDate) progress.startDate = Date.now();
            progress.completedDate = Date.now();
        } else {
            const isEpisodic = story.type === 'Anime' || story.type === 'Series';
            if (isEpisodic && story.totalChapters && progress.currentChapter + 1 > story.totalChapters) {
                progress.currentChapter = 1;
                progress.currentSeason += 1;
            } else {
                progress.currentChapter += 1;
            }

            if (progress.status !== 'Reading') {
                if (progress.status === 'Plan to Read') {
                    progress.startDate = Date.now();
                }
                progress.status = 'Reading';
            }

            if (!isEpisodic && story.totalChapters && progress.currentChapter === story.totalChapters) {
                progress.status = 'Completed';
                progress.completedDate = Date.now();
            }
        }

        progress.lastReadDate = Date.now();

        await progress.save();
        await progress.populate('story', 'title coverImage type totalChapters');

        // Emit socket update to friends (only if not private)
        if (!progress.isPrivate) {
            emitToFriends(req.user._id, 'progress_update', {
                userId: req.user._id,
                username: req.user.username,
                story: progress.story,
                currentChapter: progress.currentChapter,
                currentSeason: progress.currentSeason,
                status: progress.status
            });
        }

        res.json(progress);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   PUT /api/progress/:id/decrement
// @desc    Quick decrement chapter by 1
router.put('/:id/decrement', auth, async (req, res) => {
    try {
        const progress = await ReadingProgress.findOne({
            _id: req.params.id,
            user: req.user._id,
        });

        if (!progress) return res.status(404).json({ message: 'Progress not found' });

        const story = await Story.findById(progress.story);
        if (!story) return res.status(404).json({ message: 'Story not found' });

        if (story.type === 'Movie') {
            if ((progress.rewatchCount || 0) > 1) {
                progress.rewatchCount -= 1;
            } else {
                progress.rewatchCount = 0;
                progress.status = 'Plan to Read';
            }
        } else {
            const isEpisodic = story.type === 'Anime' || story.type === 'Series';
            if (progress.currentChapter > 1) {
                progress.currentChapter -= 1;
            } else if (progress.currentChapter === 1 && isEpisodic && progress.currentSeason > 1) {
                progress.currentSeason -= 1;
                progress.currentChapter = story.totalChapters || 1;
            } else if (progress.currentChapter > 0) {
                progress.currentChapter -= 1;
            }
        }

        progress.lastReadDate = Date.now();
        await progress.save();

        await progress.populate('story', 'title coverImage type totalChapters');

        // Emit socket update to friends (only if not private)
        if (!progress.isPrivate) {
            emitToFriends(req.user._id, 'progress_update', {
                userId: req.user._id,
                username: req.user.username,
                story: progress.story,
                currentChapter: progress.currentChapter,
                status: progress.status
            });
        }

        res.json(progress);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   DELETE /api/progress/:storyId
// @desc    Remove story from library
router.delete('/:storyId', auth, async (req, res) => {
    try {
        const progress = await ReadingProgress.findOneAndDelete({
            story: req.params.storyId,
            user: req.user._id,
        });

        if (!progress) return res.status(404).json({ message: 'Progress not found' });

        const story = await Story.findById(req.params.storyId);
        if (story) await story.calculatePopularity();

        res.json({ message: 'Removed from library' });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   GET /api/progress/user/:userId
// @desc    Get another user's reading progress (for friends)
router.get('/user/:userId', auth, async (req, res) => {
    try {
        // Check if they are friends
        const isFriend = req.user.friends.some(
            (f) => f.toString() === req.params.userId
        );

        if (!isFriend && req.params.userId !== req.user._id.toString()) {
            return res.status(403).json({ message: 'You need to be friends to see their progress' });
        }

        const { includePrivate } = req.query;
        const isAdmin = req.user.role === 'admin';
        const showPrivate = includePrivate === 'true' && isAdmin;

        const query = { user: req.params.userId };
        if (!showPrivate && req.params.userId !== req.user._id.toString()) {
            query.isPrivate = { $ne: true };
        }

        const progress = await ReadingProgress.find(query)
            .sort('-lastReadDate')
            .populate('story', 'title coverImage type totalChapters author status averageRating genres');

        // Check which ones are mutual
        const myProgress = await ReadingProgress.find({ user: req.user._id }).select('story');
        const myStoryIds = new Set(myProgress.map(p => p.story.toString()));

        const progressWithMutual = progress.map(p => ({
            ...p.toObject(),
            isMutual: p.story ? myStoryIds.has(p.story._id.toString()) : false
        }));

        res.json(progressWithMutual);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   PUT /api/progress/reorder
// @desc    Update preferenceOrder for multiple progress documents
router.put('/reorder', auth, async (req, res) => {
    try {
        const { orderedIds } = req.body;
        if (!Array.isArray(orderedIds)) {
            return res.status(400).json({ message: 'orderedIds must be an array' });
        }

        const bulkOps = orderedIds.map((id, index) => ({
            updateOne: {
                filter: { _id: id, user: req.user._id },
                update: { $set: { preferenceOrder: index + 1 } }
            }
        }));

        if (bulkOps.length > 0) {
            await ReadingProgress.bulkWrite(bulkOps);
        }

        res.json({ message: 'Order updated successfully' });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   PUT /api/progress/:storyId/favorite
// @desc    Toggle favorite status
router.put('/:storyId/favorite', auth, async (req, res) => {
    try {
        let progress = await ReadingProgress.findOne({
            story: req.params.storyId,
            user: req.user._id,
        });

        if (!progress) {
            // Check if story exists to avoid creating progress for non-existent story
            const story = await Story.findById(req.params.storyId);
            if (!story) return res.status(404).json({ message: 'Story not found' });

            const maxOrderDoc = await ReadingProgress.findOne({ user: req.user._id })
                .sort('-preferenceOrder')
                .select('preferenceOrder');
            const nextOrder = maxOrderDoc ? (maxOrderDoc.preferenceOrder || 0) + 1 : 1;

            // Create basic progress if not in library but Favorited
            progress = new ReadingProgress({
                user: req.user._id,
                story: req.params.storyId,
                status: 'Plan to Read',
                isFavorite: true,
                preferenceOrder: nextOrder,
            });
            await story.calculatePopularity();
        } else {
            progress.isFavorite = !progress.isFavorite;
        }

        await progress.save();
        res.json({ isFavorite: progress.isFavorite });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;
