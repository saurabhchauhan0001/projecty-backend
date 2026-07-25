const express = require('express')
const mongoose = require('mongoose')
const Product = require('../models/Product')
const Banner = require('../models/Banner')
const Category = require('../models/Category')

const router = express.Router()

router.get('/', async (req, res) => {
  try {
    const { search = '', category = 'all', sort = '' } = req.query
    const query = {}
    if (search) {
      query.name = { $regex: search, $options: 'i' }
    }
    if (category && category !== 'all') {
      query.category = category
    }

    let products = await Product.find(query)

    if (sort === 'price-asc') products.sort((a, b) => a.price - b.price)
    if (sort === 'price-desc') products.sort((a, b) => b.price - a.price)
    if (sort === 'rating') products.sort((a, b) => b.rating - a.rating)
    if (sort === 'newest') products.sort((a, b) => Number(Boolean(b.isNew)) - Number(Boolean(a.isNew)))

    return res.json(products)
  } catch (error) {
    return res.status(500).json({ message: error.message })
  }
})

router.get('/banners', async (_req, res) => {
  const banners = await Banner.find()
  return res.json(banners)
})

router.get('/categories', async (_req, res) => {
  const categories = await Category.find()
  return res.json(categories)
})

router.get('/:id', async (req, res) => {
  const { id } = req.params
  let product = null

  if (mongoose.Types.ObjectId.isValid(id)) {
    product = await Product.findById(id)
  }
  if (!product) {
    product = await Product.findOne({ slug: id })
  }
  if (!product) return res.status(404).json({ message: 'Product not found' })
  return res.json(product)
})

module.exports = router
