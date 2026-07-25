const express = require('express')
const Coupon = require('../models/Coupon')
const { requireAuth } = require('../utils/auth')

const router = express.Router()

router.get('/', requireAuth, async (_req, res) => {
  const coupons = await Coupon.find()
  return res.json(coupons)
})

router.post('/', requireAuth, async (req, res) => {
  try {
    const coupon = await Coupon.create(req.body)
    return res.status(201).json(coupon)
  } catch (error) {
    return res.status(500).json({ message: error.message })
  }
})

router.put('/:id', requireAuth, async (req, res) => {
  const coupon = await Coupon.findByIdAndUpdate(req.params.id, req.body, { new: true })
  if (!coupon) return res.status(404).json({ message: 'Coupon not found' })
  return res.json(coupon)
})

router.delete('/:id', requireAuth, async (req, res) => {
  const coupon = await Coupon.findByIdAndDelete(req.params.id)
  if (!coupon) return res.status(404).json({ message: 'Coupon not found' })
  return res.json({ success: true })
})

module.exports = router
