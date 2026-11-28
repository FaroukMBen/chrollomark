const express = require('express');
const Review = require('../models/Review');
const Story = require('../models/Story');
const auth = require('../middleware/auth');
const { emitToFriends } = require('../socket');

const router = express.Router();

// @route   POST /api/reviews
// @desc    Create or update a review
router.post('/', auth, async (req, res) => {
    try {
        const { storyId, rating, title, text, spoiler } = req.body;

        const story = await Story.findById(storyId);
        if (!story) return res.status(404).json({ message: 'Story not found' });

        let review = await Review.findOne({ user: req.user._id, story: storyId });

        if (review) {
            // Update existing review
            review.rating = rating;
            if (title !== undefined) review.title = title;
            if (text !== undefined) review.text = text;
            if (spoiler !== undefined) review.spoiler = spoiler;
        } else {
            // Create new review
            review = new Review({
                user: req.user._id,
                story: storyId,
                rating,
                title,
                text,
                spoiler,
            });
            story.totalReviews += 1;
            story.popularityScore += 3;
        }

        await review.save();

        // Calculate popularity (centralized)
        await story.calculatePopularity();

        await review.populate('user', 'username avatar');
        await review.populate('replies.user', 'username avatar');
        await review.populate('story', 'title type');

        // Broadcast to friends for their social feed
        emitToFriends(req.user._id, 'review_update', {
            reviewId: review._id,
            user: review.user,
            story: review.story,
            rating: review.rating,
            title: review.title,
            text: review.text,
            isNew: !req.body.reviewId // Simplified indicator
        });

        res.status(201).json(review);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   GET /api/reviews/story/:storyId
// @desc    Get reviews for a story
router.get('/story/:storyId', auth, async (req, res) => {
    try {
        const { page = 1, limit = 10, sort = '-createdAt' } = req.query;

        const reviews = await Review.find({ story: req.params.storyId })
            .sort(sort)
            .limit(parseInt(limit))
            .skip((parseInt(page) - 1) * parseInt(limit))
            .populate('user', 'username avatar')
            .populate('replies.user', 'username avatar');

        const total = await Review.countDocuments({ story: req.params.storyId });

        res.json({
            reviews,
            totalPages: Math.ceil(total / parseInt(limit)),
            currentPage: parseInt(page),
            total,
        });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   PUT /api/reviews/:id/like
// @desc    Like/unlike a review
router.put('/:id/like', auth, async (req, res) => {
    try {
        const review = await Review.findById(req.params.id);
        if (!review) return res.status(404).json({ message: 'Review not found' });

        const likeIndex = review.likes.indexOf(req.user._id);
        if (likeIndex > -1) {
            review.likes.splice(likeIndex, 1);
        } else {
            review.likes.push(req.user._id);
            const dislikeIndex = (review.dislikes || []).indexOf(req.user._id);
            if (dislikeIndex > -1) {
                review.dislikes.splice(dislikeIndex, 1);
            }
        }

        await review.save();
        await review.populate('user', 'username avatar');
        await review.populate('replies.user', 'username avatar');
        res.json(review);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   PUT /api/reviews/:id/dislike
// @desc    Dislike/undislike a review
router.put('/:id/dislike', auth, async (req, res) => {
    try {
        const review = await Review.findById(req.params.id);
        if (!review) return res.status(404).json({ message: 'Review not found' });

        if (!review.dislikes) review.dislikes = [];
        const dislikeIndex = review.dislikes.indexOf(req.user._id);
        if (dislikeIndex > -1) {
            review.dislikes.splice(dislikeIndex, 1);
        } else {
            review.dislikes.push(req.user._id);
            const likeIndex = review.likes.indexOf(req.user._id);
            if (likeIndex > -1) {
                review.likes.splice(likeIndex, 1);
            }
        }

        await review.save();
        await review.populate('user', 'username avatar');
        await review.populate('replies.user', 'username avatar');
        res.json(review);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   POST /api/reviews/:id/reply
// @desc    Add a reply to a review thread
router.post('/:id/reply', auth, async (req, res) => {
    try {
        const text = (req.body.text || '').trim();
        if (!text) return res.status(400).json({ message: 'Reply text is required' });
        if (text.length > 500) return res.status(400).json({ message: 'Reply cannot exceed 500 characters' });

        const review = await Review.findById(req.params.id);
        if (!review) return res.status(404).json({ message: 'Review not found' });

        if (!review.replies) review.replies = [];
        review.replies.push({ user: req.user._id, text });

        await review.save();
        await review.populate('user', 'username avatar');
        await review.populate('replies.user', 'username avatar');
        res.status(201).json(review);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   DELETE /api/reviews/:id/reply/:replyId
// @desc    Delete a reply from a review thread
router.delete('/:id/reply/:replyId', auth, async (req, res) => {
    try {
        const review = await Review.findById(req.params.id);
        if (!review) return res.status(404).json({ message: 'Review not found' });

        const reply = review.replies?.id(req.params.replyId);
        if (!reply) return res.status(404).json({ message: 'Reply not found' });

        if (reply.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
            return res.status(403).json({ message: 'Not authorized' });
        }

        review.replies.pull({ _id: req.params.replyId });
        await review.save();
        await review.populate('user', 'username avatar');
        await review.populate('replies.user', 'username avatar');
        res.json(review);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   PUT /api/reviews/:id/reply/:replyId/like
// @desc    Like/unlike a reply
router.put('/:id/reply/:replyId/like', auth, async (req, res) => {
    try {
        const review = await Review.findById(req.params.id);
        if (!review) return res.status(404).json({ message: 'Review not found' });

        const reply = review.replies?.id(req.params.replyId);
        if (!reply) return res.status(404).json({ message: 'Reply not found' });

        if (!reply.likes) reply.likes = [];
        if (!reply.dislikes) reply.dislikes = [];

        const likeIndex = reply.likes.indexOf(req.user._id);
        if (likeIndex > -1) {
            reply.likes.splice(likeIndex, 1);
        } else {
            reply.likes.push(req.user._id);
            const dislikeIndex = reply.dislikes.indexOf(req.user._id);
            if (dislikeIndex > -1) reply.dislikes.splice(dislikeIndex, 1);
        }

        await review.save();
        await review.populate('user', 'username avatar');
        await review.populate('replies.user', 'username avatar');
        res.json(review);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   PUT /api/reviews/:id/reply/:replyId/dislike
// @desc    Dislike/undislike a reply
router.put('/:id/reply/:replyId/dislike', auth, async (req, res) => {
    try {
        const review = await Review.findById(req.params.id);
        if (!review) return res.status(404).json({ message: 'Review not found' });

        const reply = review.replies?.id(req.params.replyId);
        if (!reply) return res.status(404).json({ message: 'Reply not found' });

        if (!reply.likes) reply.likes = [];
        if (!reply.dislikes) reply.dislikes = [];

        const dislikeIndex = reply.dislikes.indexOf(req.user._id);
        if (dislikeIndex > -1) {
            reply.dislikes.splice(dislikeIndex, 1);
        } else {
            reply.dislikes.push(req.user._id);
            const likeIndex = reply.likes.indexOf(req.user._id);
            if (likeIndex > -1) reply.likes.splice(likeIndex, 1);
        }

        await review.save();
        await review.populate('user', 'username avatar');
        await review.populate('replies.user', 'username avatar');
        res.json(review);
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

// @route   DELETE /api/reviews/:id
// @desc    Delete a review
router.delete('/:id', auth, async (req, res) => {
    try {
        const review = await Review.findOne({ _id: req.params.id, user: req.user._id });
        if (!review) return res.status(404).json({ message: 'Review not found' });

        const storyId = review.story;
        await review.deleteOne();

        // Update story stats and calculate popularity
        const story = await Story.findById(storyId);
        if (story) {
            story.totalReviews = Math.max(0, (story.totalReviews || 0) - 1);
            await story.calculatePopularity();
        }

        res.json({ message: 'Review deleted' });
    } catch (error) {
        res.status(500).json({ message: 'Server error' });
    }
});

module.exports = router;
