/**
 * Sambidhan AI - Backend Authentication Code
 * This file contains MongoDB schemas and Express routes for authentication
 * Add this code to your backend server at https://bcat-api-server-5a8bd4496e19.herokuapp.com/
 */

// =====================================================
// 1. USER MODEL (models/User.js)
// =====================================================

const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Please provide a name'],
        trim: true,
        maxlength: [100, 'Name cannot exceed 100 characters']
    },
    email: {
        type: String,
        required: [true, 'Please provide an email'],
        unique: true,
        lowercase: true,
        trim: true,
        match: [/^\w+([.-]?\w+)*@\w+([.-]?\w+)*(\.\w{2,3})+$/, 'Please provide a valid email']
    },
    password: {
        type: String,
        required: [true, 'Please provide a password'],
        minlength: [6, 'Password must be at least 6 characters'],
        select: false // Don't return password in queries by default
    },
    profession: {
        type: String,
        enum: ['advocate', 'student', 'judge', 'corporate', 'academic', 'other'],
        default: 'other'
    },
    role: {
        type: String,
        enum: ['user', 'admin'],
        default: 'user'
    },
    avatar: {
        type: String,
        default: null
    },
    isVerified: {
        type: Boolean,
        default: false
    },
    lastLogin: {
        type: Date,
        default: null
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

// Hash password before saving
userSchema.pre('save', async function (next) {
    if (!this.isModified('password')) {
        return next();
    }
    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    next();
});

// Compare password method
userSchema.methods.comparePassword = async function (enteredPassword) {
    return await bcrypt.compare(enteredPassword, this.password);
};

// Get user initials for avatar
userSchema.methods.getInitials = function () {
    const names = this.name.split(' ');
    if (names.length >= 2) {
        return (names[0][0] + names[names.length - 1][0]).toUpperCase();
    }
    return this.name.substring(0, 2).toUpperCase();
};

const User = mongoose.model('User', userSchema);

module.exports = User;


// =====================================================
// 2. AUTH CONTROLLER (controllers/authController.js)
// =====================================================

const jwt = require('jsonwebtoken');
// const User = require('../models/User');

// JWT Secret - Store this in environment variables!
const JWT_SECRET = process.env.JWT_SECRET || 'sambidhan-ai-secret-key-change-in-production';
const JWT_EXPIRE = process.env.JWT_EXPIRE || '7d';

// Generate JWT Token
const generateToken = (userId) => {
    return jwt.sign({ id: userId }, JWT_SECRET, {
        expiresIn: JWT_EXPIRE
    });
};

// @desc    Register user
// @route   POST /api/auth/register
// @access  Public
const register = async (req, res) => {
    try {
        const { name, email, password, profession } = req.body;

        // Check if user already exists
        const existingUser = await User.findOne({ email: email.toLowerCase() });
        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: 'An account with this email already exists'
            });
        }

        // Create user
        const user = await User.create({
            name,
            email: email.toLowerCase(),
            password,
            profession: profession || 'other'
        });

        // Generate token
        const token = generateToken(user._id);

        // Update last login
        user.lastLogin = new Date();
        await user.save();

        res.status(201).json({
            success: true,
            message: 'Registration successful',
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                profession: user.profession,
                role: user.role,
                initials: user.getInitials(),
                createdAt: user.createdAt
            }
        });

    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Server error during registration'
        });
    }
};

// @desc    Login user
// @route   POST /api/auth/login
// @access  Public
const login = async (req, res) => {
    try {
        const { email, password } = req.body;

        // Validate email and password
        if (!email || !password) {
            return res.status(400).json({
                success: false,
                message: 'Please provide email and password'
            });
        }

        // Find user and include password
        const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        // Check password
        const isMatch = await user.comparePassword(password);

        if (!isMatch) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        // Generate token
        const token = generateToken(user._id);

        // Update last login
        user.lastLogin = new Date();
        await user.save();

        res.status(200).json({
            success: true,
            message: 'Login successful',
            token,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                profession: user.profession,
                role: user.role,
                initials: user.getInitials(),
                lastLogin: user.lastLogin
            }
        });

    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Server error during login'
        });
    }
};

// @desc    Get current user profile
// @route   GET /api/auth/profile
// @access  Private
const getProfile = async (req, res) => {
    try {
        const user = await User.findById(req.user.id);

        if (!user) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }

        res.status(200).json({
            success: true,
            user: {
                id: user._id,
                name: user.name,
                email: user.email,
                profession: user.profession,
                role: user.role,
                initials: user.getInitials(),
                createdAt: user.createdAt,
                lastLogin: user.lastLogin
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message || 'Server error'
        });
    }
};

// @desc    Logout user
// @route   POST /api/auth/logout
// @access  Private
const logout = async (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Logged out successfully'
    });
};

module.exports = { register, login, getProfile, logout };


// =====================================================
// 3. AUTH MIDDLEWARE (middleware/auth.js)
// =====================================================

const authMiddleware = async (req, res, next) => {
    try {
        let token;

        // Check for token in Authorization header
        if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
            token = req.headers.authorization.split(' ')[1];
        }

        if (!token) {
            return res.status(401).json({
                success: false,
                message: 'Not authorized, no token'
            });
        }

        try {
            // Verify token
            const decoded = jwt.verify(token, JWT_SECRET);

            // Get user from token
            req.user = await User.findById(decoded.id).select('-password');

            if (!req.user) {
                return res.status(401).json({
                    success: false,
                    message: 'User not found'
                });
            }

            next();
        } catch (error) {
            return res.status(401).json({
                success: false,
                message: 'Not authorized, invalid token'
            });
        }
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Server error in auth middleware'
        });
    }
};

module.exports = { authMiddleware };


// =====================================================
// 4. AUTH ROUTES (routes/authRoutes.js)
// =====================================================

const express = require('express');
const router = express.Router();
// const { register, login, getProfile, logout } = require('../controllers/authController');
// const { authMiddleware } = require('../middleware/auth');

// Public routes
router.post('/register', register);
router.post('/login', login);

// Protected routes
router.get('/profile', authMiddleware, getProfile);
router.post('/logout', authMiddleware, logout);

module.exports = router;


// =====================================================
// 5. ADD TO SERVER (server.js or app.js)
// =====================================================

/*
Add this to your main server file:

const authRoutes = require('./routes/authRoutes');

// Mount the auth routes
app.use('/api/auth', authRoutes);

Required npm packages:
npm install mongoose bcryptjs jsonwebtoken

Environment variables needed:
JWT_SECRET=your-super-secret-key-change-this
JWT_EXPIRE=7d
MONGODB_URI=your-mongodb-connection-string
*/


// =====================================================
// 6. MONGODB COLLECTION STRUCTURE
// =====================================================

/*
Collection Name: users

Document Structure:
{
    _id: ObjectId,
    name: String,
    email: String (unique, lowercase),
    password: String (hashed),
    profession: String (enum: advocate, student, judge, corporate, academic, other),
    role: String (enum: user, admin),
    avatar: String (nullable),
    isVerified: Boolean,
    lastLogin: Date,
    createdAt: Date,
    updatedAt: Date
}

Indexes:
- email: unique index
- createdAt: -1 (descending for sorting)
*/
