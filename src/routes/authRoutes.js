const express = require('express')
const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const nodemailer = require('nodemailer')
const User = require('../models/User')
const { generateToken, requireAuth } = require('../utils/auth')

const router = express.Router()

// Store OTPs in memory (for development - in production use Redis or database)
const otpStore = new Map()
const devUsers = new Map()

const isDbConnected = () => User.db.readyState === 1

const toAuthUser = (user) => ({
  id: user._id?.toString?.() || user.id,
  name: user.name,
  email: user.email,
  role: user.role,
})

// Create nodemailer transporter
const createTransporter = () => {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_EMAIL,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  })
}

router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body
    if (!email) return res.status(400).json({ message: 'Email is required' })

    const user = await User.findOne({ email })
    if (!user) return res.status(404).json({ message: 'User not found' })

    // Generate 6-digit OTP
    const otp = crypto.randomInt(100000, 999999).toString()
    otpStore.set(email, { otp, expiresAt: Date.now() + 10 * 60 * 1000 }) // 10 minutes expiry

    console.log(`OTP for ${email}: ${otp}`) // Log OTP for development

    // Send email
    if (process.env.GMAIL_EMAIL && process.env.GMAIL_APP_PASSWORD) {
      try {
        const transporter = createTransporter()
        const mailOptions = {
          from: process.env.GMAIL_EMAIL,
          to: email,
          subject: 'Password Reset OTP - MarketNest',
          html: `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
              <h2 style="color: #4f46e5;">Password Reset Request</h2>
              <p>You have requested to reset your password for your MarketNest account.</p>
              <p style="font-size: 24px; font-weight: bold; background: #f3f4f6; padding: 15px; text-align: center; border-radius: 8px;">${otp}</p>
              <p>This OTP will expire in 10 minutes.</p>
              <p>If you did not request this, please ignore this email.</p>
              <p style="color: #6b7280; font-size: 12px;">This is an automated email. Please do not reply.</p>
            </div>
          `,
        }
        await transporter.sendMail(mailOptions)
        return res.json({ message: 'OTP sent successfully to your email' })
      } catch (emailError) {
        console.error('Email sending failed:', emailError)
        // Fallback: return OTP in response if email fails
        return res.json({ message: 'OTP sent successfully', otp: otp })
      }
    } else {
      // No email configured, return OTP for development
      return res.json({ message: 'OTP sent successfully', otp: otp })
    }
  } catch (error) {
    return res.status(500).json({ message: error.message })
  }
})

router.post('/verify-otp', async (req, res) => {
  try {
    const { email, otp } = req.body
    if (!email || !otp) return res.status(400).json({ message: 'Email and OTP are required' })

    const storedOtp = otpStore.get(email)
    if (!storedOtp) return res.status(400).json({ message: 'Invalid or expired OTP' })

    if (Date.now() > storedOtp.expiresAt) {
      otpStore.delete(email)
      return res.status(400).json({ message: 'OTP expired' })
    }

    if (storedOtp.otp !== otp) return res.status(400).json({ message: 'Invalid OTP' })

    otpStore.delete(email)
    return res.json({ message: 'OTP verified successfully' })
  } catch (error) {
    return res.status(500).json({ message: error.message })
  }
})

router.post('/reset-password', async (req, res) => {
  try {
    const { email, newPassword } = req.body
    if (!email || !newPassword) return res.status(400).json({ message: 'Email and new password are required' })

    const user = await User.findOne({ email })
    if (!user) return res.status(404).json({ message: 'User not found' })

    const hashedPassword = await bcrypt.hash(newPassword, 10)
    user.password = hashedPassword
    await user.save()

    return res.json({ message: 'Password reset successfully' })
  } catch (error) {
    return res.status(500).json({ message: error.message })
  }
})

router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body
    if (!name || !email || !password) return res.status(400).json({ message: 'Missing required fields' })
    const normalizedEmail = email.toLowerCase().trim()

    if (!isDbConnected()) {
      if (devUsers.has(normalizedEmail)) return res.status(409).json({ message: 'Email already registered' })

      const hashedPassword = await bcrypt.hash(password, 10)
      const user = {
        id: `dev_${Date.now()}`,
        name: name.trim(),
        email: normalizedEmail,
        password: hashedPassword,
        role: 'customer',
      }

      devUsers.set(normalizedEmail, user)
      const token = generateToken(user)
      return res.status(201).json({ user: toAuthUser(user), token })
    }

    const exists = await User.findOne({ email: normalizedEmail })
    if (exists) return res.status(409).json({ message: 'Email already registered' })

    const baseUsername = name.toLowerCase().replace(/\s+/g, '_') || 'user'
    const username = `${baseUsername}_${Date.now()}`
    const hashedPassword = await bcrypt.hash(password, 10)
    const user = await User.create({ name, username, email: normalizedEmail, password: hashedPassword })

    const token = generateToken(user)
    return res.status(201).json({ user: toAuthUser(user), token })
  } catch (error) {
    return res.status(500).json({ message: error.message })
  }
})

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body
    const normalizedEmail = email?.toLowerCase().trim()

    if (!normalizedEmail || !password) return res.status(400).json({ message: 'Email and password are required' })

    if (!isDbConnected()) {
      const user = devUsers.get(normalizedEmail)
      if (!user) return res.status(401).json({ message: 'Invalid credentials' })

      const isValid = await bcrypt.compare(password, user.password)
      if (!isValid) return res.status(401).json({ message: 'Invalid credentials' })

      const token = generateToken(user)
      return res.json({ user: toAuthUser(user), token })
    }

    const user = await User.findOne({ email: normalizedEmail })
    if (!user) return res.status(401).json({ message: 'Invalid credentials' })

    const isValid = await bcrypt.compare(password, user.password)
    if (!isValid) return res.status(401).json({ message: 'Invalid credentials' })

    const token = generateToken(user)
    return res.json({ user: toAuthUser(user), token })
  } catch (error) {
    return res.status(500).json({ message: error.message })
  }
})

router.get('/me', requireAuth, async (req, res) => {
  try {
    const user = await User.findById(req.user.id).select('-password')
    if (!user) return res.status(404).json({ message: 'User not found' })
    return res.json({ user })
  } catch (error) {
    return res.status(500).json({ message: error.message })
  }
})

router.post('/logout', (_req, res) => res.json({ success: true }))

module.exports = router
