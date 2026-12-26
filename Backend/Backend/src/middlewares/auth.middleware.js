
const jwt = require("jsonwebtoken")

async function authUser(req, res, next) {

    const token = req.cookies.accessToken

    if (!token) {
        return res.status(401).json({
            message: "Access token not provided."
        })
    }

    try {

        const decoded = jwt.verify(
            token,
            process.env.ACCESS_TOKEN_SECRET
        )

        req.user = decoded

        next()

    } catch (err) {

        return res.status(401).json({
            message: "Invalid or expired access token."
        })
    }

}

module.exports = { authUser }
