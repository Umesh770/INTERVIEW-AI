
const userModel = require("../models/user.model")
const bcrypt = require("bcryptjs")
const jwt = require("jsonwebtoken")
const crypto = require("crypto")

const refreshTokenModel = require("../models/refreshToken.model")

const {
    generateAccessToken,
    generateRefreshToken
} = require("../utils/generateTokens")


// Cookie configuration
const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: process.env.NODE_ENV === "production" ? "none" : "lax"
}


// Hash refresh token before storing in database
function hashToken(token) {

    return crypto
        .createHash("sha256")
        .update(token)
        .digest("hex")
}


// Generate and save tokens
async function setAuthCookies(user, res) {

    const accessToken = generateAccessToken(user)
    const refreshToken = generateRefreshToken(user)

    const tokenHash = hashToken(refreshToken)

    await refreshTokenModel.create({
        userId: user._id,
        tokenHash,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    })

    res.cookie("accessToken", accessToken, {
        ...cookieOptions,
        maxAge: 15 * 60 * 1000
    })

    res.cookie("refreshToken", refreshToken, {
        ...cookieOptions,
        maxAge: 30 * 24 * 60 * 60 * 1000
    })
}


/**
 * Register User
 */
async function registerUserController(req, res) {

    const { username, email, password } = req.body

    if (!username || !email || !password) {
        return res.status(400).json({
            message: "Please provide username, email and password"
        })
    }

    const isUserAlreadyExists = await userModel.findOne({
        $or: [{ username }, { email }]
    })

    if (isUserAlreadyExists) {
        return res.status(400).json({
            message: "Account already exists with this email address or username"
        })
    }

    const hash = await bcrypt.hash(password, 10)

    const user = await userModel.create({
        username,
        email,
        password: hash
    })

    

    res.status(201).json({
        message: "User registered successfully",
        user: {
            id: user._id,
            username: user.username,
            email: user.email
        }
    })
}


/**
 * Login User
 */
async function loginUserController(req, res) {

    const { email, password } = req.body

    const user = await userModel.findOne({ email })

    if (!user) {
        return res.status(400).json({
            message: "Invalid email or password"
        })
    }

    const isPasswordValid = await bcrypt.compare(
        password,
        user.password
    )

    if (!isPasswordValid) {
        return res.status(400).json({
            message: "Invalid email or password"
        })
    }

    await setAuthCookies(user, res)

    res.status(200).json({
        message: "User loggedIn successfully.",
        user: {
            id: user._id,
            username: user.username,
            email: user.email
        }
    })
}


/**
 * Refresh Access Token
 */
async function refreshTokenController(req, res) {

    const refreshToken = req.cookies.refreshToken

    if (!refreshToken) {
        return res.status(401).json({
            message: "Refresh token not provided"
        })
    }

    try {

        const decoded = jwt.verify(
            refreshToken,
            process.env.REFRESH_TOKEN_SECRET
        )

        const tokenHash = hashToken(refreshToken)

        const existingToken = await refreshTokenModel.findOne({
            userId: decoded.id,
            tokenHash,
            expiresAt: { $gt: new Date() }
        })

        if (!existingToken) {
            return res.status(401).json({
                message: "Invalid or expired refresh token"
            })
        }

        const user = await userModel.findById(decoded.id)

        if (!user) {
            await refreshTokenModel.deleteOne({
                _id: existingToken._id
            })

            return res.status(401).json({
                message: "User not found"
            })
        }

        // Revoke old refresh token
        const deletedToken = await refreshTokenModel.deleteOne({
            _id: existingToken._id
        })

        if (deletedToken.deletedCount !== 1) {
            return res.status(401).json({
                message: "Refresh token already used"
            })
        }

        // Generate new access and refresh tokens
        await setAuthCookies(user, res)

        return res.status(200).json({
            message: "Token refreshed successfully"
        })

    } catch (err) {

        return res.status(401).json({
            message: "Invalid or expired refresh token"
        })
    }
}


/**
 * Logout User
 */
async function logoutUserController(req, res) {

    const refreshToken = req.cookies.refreshToken

    if (refreshToken) {

        const tokenHash = hashToken(refreshToken)

        await refreshTokenModel.deleteOne({
            tokenHash
        })
    }

    res.clearCookie("accessToken", cookieOptions)
    res.clearCookie("refreshToken", cookieOptions)

    res.status(200).json({
        message: "User logged out successfully"
    })
}


/**
 * Get Current User
 */
async function getMeController(req, res) {
        res.set("Cache-Control", "no-store");
    const user = await userModel.findById(req.user.id)

    if (!user) {
        return res.status(404).json({
            message: "User not found"
        })
    }

    res.status(200).json({
        message: "User details fetched successfully",
        user: {
            id: user._id,
            username: user.username,
            email: user.email
        }
    })
}


module.exports = {
    registerUserController,
    loginUserController,
    refreshTokenController,
    logoutUserController,
    getMeController
}
