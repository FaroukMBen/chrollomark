const mongoose = require('mongoose');
const ReadingProgress = require('./ReadingProgress');
const Review = require('./Review');
const Collection = require('./Collection');

const storySchema = new mongoose.Schema(
    {
        title: {
            type: String,
            required: [true, 'Title is required'],
            trim: true,
            maxlength: [200, 'Title cannot exceed 200 characters'],
        },
        coverImage: {
            type: String,
            default: '',
        },
        description: {
            type: String,
            maxlength: [10000, 'Description cannot exceed 10000 characters'],
            default: '',
        },
        type: {
            type: String,
            enum: ['Manga', 'Webtoon', 'Anime', 'Manhwa', 'Manhua', 'Movie', 'Series', 'Book'],
            default: 'Manga',
        },
        genres: [
            {
                type: String,
                trim: true,
            },
        ],
        author: {
            type: String,
            trim: true,
            default: 'Unknown',
        },
        status: {
            type: String,
            enum: ['Ongoing', 'Completed', 'Hiatus', 'Cancelled'],
            default: 'Ongoing',
        },
        totalChapters: {
            type: Number,
            default: null,
        },
        totalSeasons: {
            type: Number,
            default: null,
        },
        seasons: [
            {
                seasonNumber: { type: Number, required: true },
                name: { type: String, default: '' },
                episodeCount: { type: Number, default: 0 },
                airDate: { type: String, default: '' },
                posterUrl: { type: String, default: '' },
                overview: { type: String, default: '' },
            },
        ],
        addedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        averageRating: {
            type: Number,
            default: 0,
            min: 0,
            max: 5,
        },
        totalReviews: {
            type: Number,
            default: 0,
        },
        totalReaders: {
            type: Number,
            default: 0,
        },
        views: {
            type: Number,
            default: 0,
        },
        viewedBy: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'User',
            }
        ],
        mangadexId: {
            type: String,
            default: null,
            index: true,
        },
        anilistId: {
            type: Number,
            default: null,
            index: true,
        },
        tmdbId: {
            type: Number,
            default: null,
            index: true,
        },
        wikidataId: {
            type: String,
            default: null,
            index: true,
        },
        openLibraryId: {
            type: String,
            default: null,
            index: true,
        },
        year: {
            type: Number,
            default: null,
        },
        contentRating: {
            type: String,
            enum: ['safe', 'suggestive', 'erotica', 'pornographic'],
            default: 'safe',
        },
        likes: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'User',
            }
        ],
        dislikes: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: 'User',
            }
        ],
        popularityScore: {
            type: Number,
            default: 0,
            index: true,
        },
        licenseStatus: {
            type: String,
            enum: ['independent', 'tmdb_commercial', 'external_restricted'],
            default: 'independent',
            index: true,
        },
        dependentOn: [
            {
                type: String,
                enum: ['tmdb', 'anilist', 'mangadex', 'other'],
            },
        ],
        coverSource: {
            type: String,
            enum: ['none', 'user', 'wikidata', 'openlibrary', 'tmdb', 'anilist', 'mangadex', 'other'],
            default: 'none',
        },
        synopsisSource: {
            type: String,
            enum: ['none', 'user', 'wikidata', 'openlibrary', 'tmdb', 'anilist', 'mangadex', 'other'],
            default: 'none',
        },
        metadataSource: {
            type: String,
            enum: ['user', 'wikidata', 'openlibrary', 'tmdb', 'anilist', 'mangadex', 'mixed'],
            default: 'user',
        },
    },
    {
        timestamps: true,
    }
);

// Text index for search
storySchema.index({ title: 'text', description: 'text', author: 'text' });

const EXTERNAL_SOURCES = new Set(['tmdb', 'anilist', 'mangadex', 'other']);
const RESTRICTED_SOURCES = new Set(['anilist', 'mangadex', 'other']);

storySchema.methods.recomputeLicenseStatus = function () {
    const deps = new Set();
    for (const src of [this.coverSource, this.synopsisSource, this.metadataSource]) {
        if (src && EXTERNAL_SOURCES.has(src)) {
            deps.add(src);
        }
    }
    this.dependentOn = Array.from(deps);

    if (this.dependentOn.some((d) => RESTRICTED_SOURCES.has(d))) {
        this.licenseStatus = 'external_restricted';
    } else if (this.dependentOn.includes('tmdb')) {
        this.licenseStatus = 'tmdb_commercial';
    } else {
        this.licenseStatus = 'independent';
    }
};

storySchema.pre('save', function (next) {
    if (
        this.isNew ||
        this.isModified('coverSource') ||
        this.isModified('synopsisSource') ||
        this.isModified('metadataSource')
    ) {
        this.recomputeLicenseStatus();
    }
    if (typeof next === 'function') next();
});

// Centralized Popularity Logic
storySchema.statics.getPopularityFormula = function () {
    return {
        VIEW: 2,
        LIKE: 3,
        DISLIKE: -3,
        READER: 3,
        COLLECTION: 5
    };
};

// Deep recalculation for a story
storySchema.methods.calculatePopularity = async function () {
    const formula = this.constructor.getPopularityFormula();

    // 1. Unique Views (from viewedBy array)
    const viewPoints = (this.viewedBy?.length || 0) * formula.VIEW;

    // 2. Reviews (Linear weighted: start -2, +2 per star)
    // 1★ = -2, 2★ = 0, 3★ = 2, 4★ = 4, 5★ = 6 -- at least for the moment :)
    const reviews = await mongoose.model('Review').find({ story: this._id });
    const reviewPoints = reviews.reduce((sum, r) => {
        return sum + (r.rating - 2) * 2;
    }, 0);
    const reviewCount = reviews.length;

    // 3. Readers (+3 each)
    const readerCount = await mongoose.model('ReadingProgress').countDocuments({ story: this._id });
    const readerPoints = readerCount * formula.READER;

    // 4. Collection (+5 once per user)
    const collectionUsers = await mongoose.model('Collection').distinct('user', { stories: this._id });
    const collectionPoints = collectionUsers.length * formula.COLLECTION;

    // 5. Likes and Dislikes
    const likePoints = (this.likes?.length || 0) * formula.LIKE;
    const dislikePoints = (this.dislikes?.length || 0) * formula.DISLIKE;

    this.popularityScore = viewPoints + reviewPoints + readerPoints + collectionPoints + likePoints + dislikePoints;
    this.totalReviews = reviewCount;
    this.totalReaders = readerCount;
    this.views = this.viewedBy?.length || 0; // Sync view count to unique users too

    return this.save();
};

module.exports = mongoose.model('Story', storySchema);
