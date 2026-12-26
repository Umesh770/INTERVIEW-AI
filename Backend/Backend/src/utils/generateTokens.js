
const jwt = require("jsonwebtoken")

function generateAccessToken(user) {

    return jwt.sign(
        {
            id: user._id,
            username: user.username
        },
        process.env.ACCESS_TOKEN_SECRET,
        {
            expiresIn: "15m"
        }
    )
}

function generateRefreshToken(user) {

    return jwt.sign(
        {
            id: user._id
        },
        process.env.REFRESH_TOKEN_SECRET,
        {
            expiresIn: "30d"
        }
    )
}

module.exports = {
    generateAccessToken,
    generateRefreshToken
}
