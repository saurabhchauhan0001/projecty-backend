const express = require('express')
const crypto = require('crypto')
const Razorpay = require('razorpay')
const Order = require('../models/Order')
const Product = require('../models/Product')
const { requireAuth } = require('../utils/auth')

const router = express.Router()
let razorpayClient

const getRazorpayClient = () => {
  if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
    throw new Error('Razorpay keys are not configured on the backend')
  }

  if (!razorpayClient) {
    razorpayClient = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    })
  }

  return razorpayClient
}

const calculateOrderTotal = async (items = []) => {
  let total = 0

  for (const item of items) {
    const product = await Product.findById(item.product)
    if (!product) {
      throw new Error('Product not found')
    }

    total += product.price * item.quantity
  }

  return total
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const orders = await Order.find({ user: req.user.id }).populate('items.product')
    return res.json(orders)
  } catch (error) {
    return res.status(500).json({ message: error.message })
  }
})

router.post('/create-order', requireAuth, async (req, res) => {
  try {
    const { items = [], shippingAddress = {} } = req.body

    const total = await calculateOrderTotal(items)
    const razorpayOrder = await getRazorpayClient().orders.create({
      amount: Math.round(total * 100),
      currency: 'INR',
      receipt: `order_${Date.now()}`,
      notes: {
        userId: req.user.id,
        city: shippingAddress.city || '',
        country: shippingAddress.country || 'India',
      },
    })

    return res.status(201).json({
      id: razorpayOrder.id,
      amount: razorpayOrder.amount,
      currency: razorpayOrder.currency,
    })
  } catch (error) {
    return res.status(400).json({ message: error.message || 'Unable to create Razorpay order' })
  }
})

router.post('/verify-payment', requireAuth, async (req, res) => {
  try {
    const { items = [], shippingAddress = {}, razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body

    if (!process.env.RAZORPAY_KEY_SECRET) {
      return res.status(500).json({ message: 'Razorpay secret is not configured on the backend' })
    }

    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex')

    if (expectedSignature !== razorpay_signature) {
      return res.status(400).json({ message: 'Invalid payment signature' })
    }

    const total = await calculateOrderTotal(items)
    const order = await Order.create({
      user: req.user.id,
      items,
      total,
      paymentMethod: 'Razorpay',
      paymentStatus: 'Paid',
      razorpayOrderId: razorpay_order_id,
      razorpayPaymentId: razorpay_payment_id,
      razorpaySignature,
      shippingAddress,
    })

    return res.status(201).json(order)
  } catch (error) {
    return res.status(400).json({ message: error.message || 'Unable to verify Razorpay payment' })
  }
})

router.post('/', requireAuth, async (req, res) => {
  try {
    const { items = [], shippingAddress = {} } = req.body
    const total = await calculateOrderTotal(items)

    const order = await Order.create({
      user: req.user.id,
      items,
      total,
      paymentMethod: 'Cash on Delivery',
      paymentStatus: 'Pending',
      shippingAddress,
    })

    return res.status(201).json(order)
  } catch (error) {
    return res.status(400).json({ message: error.message || 'Unable to create order' })
  }
})

router.get('/:id/tracking', requireAuth, async (req, res) => {
  const order = await Order.findById(req.params.id)
  if (!order) return res.status(404).json({ message: 'Order found' })
  return res.json({ orderId: order._id, status: order.status })
})

module.exports = router
