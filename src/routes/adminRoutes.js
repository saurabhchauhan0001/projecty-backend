const express = require('express')
const Order = require('../models/Order')
const Product = require('../models/Product')
const User = require('../models/User')
const Banner = require('../models/Banner')
const Category = require('../models/Category')
const Coupon = require('../models/Coupon')
const { requireAuth } = require('../utils/auth')

const router = express.Router()

const isAdmin = (req, _res, next) => {
  if (req.user?.role !== 'admin') return _res.status(403).json({ message: 'Admin access required' })
  next()
}

router.get('/dashboard', requireAuth, isAdmin, async (_req, res) => {
  const [metrics, orders, products, users, banners, categories, coupons] = await Promise.all([
    Promise.resolve({
      revenue: 12000,
      orders: await Order.countDocuments(),
      customers: await User.countDocuments({ role: 'customer' }),
      products: await Product.countDocuments(),
    }),
    Order.find().limit(10),
    Product.find().limit(10),
    User.find().limit(10),
    Banner.find(),
    Category.find(),
    Coupon.find(),
  ])

  return res.json({ metrics, salesData: [], products, orders, users, banners, categories, coupons })
})

router.get('/:resource', requireAuth, isAdmin, async (req, res) => {
  const { resource } = req.params
  const modelMap = {
    products: Product,
    orders: Order,
    users: User,
    banners: Banner,
    categories: Category,
    coupons: Coupon,
  }

  const Model = modelMap[resource]
  if (!Model) return res.status(404).json({ message: 'Resource not found' })

  const items = await Model.find()
  return res.json(items)
})

module.exports = router
