const express = require('express')
const router = express.Router()

router.post('/sync', (_req, res) => {
  res.json({ success: true })
})

router.post('/coupon', (req, res) => {
  const { code } = req.body
  if (!code) return res.status(400).json({ message: 'Coupon code is required' })
  return res.json({ valid: true, discount: 10, message: 'Coupon applied' })
})

module.exports = router
