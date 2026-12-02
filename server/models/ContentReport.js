const mongoose = require('mongoose');

const contentReportSchema = new mongoose.Schema(
    {
        reporter: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            index: true,
        },
        targetType: {
            type: String,
            enum: ['story', 'review', 'reply', 'user'],
            required: true,
            index: true,
        },
        targetId: {
            type: String,
            required: true,
            index: true,
        },
        parentId: {
            type: String,
            default: null,
        },
        targetLabel: {
            type: String,
            trim: true,
            maxlength: 200,
            default: '',
        },
        reason: {
            type: String,
            enum: ['spam', 'harassment', 'inappropriate', 'spoiler', 'copyright', 'misinformation', 'other'],
            required: true,
        },
        details: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: '',
        },
        status: {
            type: String,
            enum: ['pending', 'reviewed', 'resolved', 'dismissed'],
            default: 'pending',
            index: true,
        },
        resolvedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null,
        },
    },
    { timestamps: true }
);

contentReportSchema.index({ reporter: 1, targetType: 1, targetId: 1 });

module.exports = mongoose.model('ContentReport', contentReportSchema);
