
const mongoose = require("mongoose")

const refreshTokenSchema = new mongoose.Schema({

    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "users",
        required: true
    },

    tokenHash: {
        type: String,
        required: true
    },

    expiresAt: {
        type: Date,
        required: true
    }

}, {
    timestamps: true
})

// Automatically delete expired refresh tokens
refreshTokenSchema.index(
    { expiresAt: 1 },
    { expireAfterSeconds: 0 }
)

const refreshTokenModel = mongoose.model(
    "refreshTokens",
    refreshTokenSchema
)

module.exports = refreshTokenModel
