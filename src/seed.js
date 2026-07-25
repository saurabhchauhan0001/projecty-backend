const path = require('path')
const { pathToFileURL } = require('url')
const bcrypt = require('bcryptjs')
const User = require('./models/User')
const Product = require('./models/Product')
const Banner = require('./models/Banner')
const Category = require('./models/Category')
const Coupon = require('./models/Coupon')
const Order = require('./models/Order')

const CATALOG_VERSION = 'marketnest-v1'

const loadCatalog = async () => {
  const mockPath = path.join(__dirname, '../../frontend/src/data/mockData.js')
  const { categories, banners, products } = await import(pathToFileURL(mockPath).href)
  return { categories, banners, products }
}

const seedCatalog = async () => {
  const { categories, banners, products } = await loadCatalog()

  await Product.deleteMany({})
  await Category.deleteMany({})
  await Banner.deleteMany({})

  await Category.insertMany(
    categories.map((category) => ({
      name: category.name,
      slug: category.id,
      image: category.image,
    })),
  )

  await Banner.insertMany(
    banners.map((banner) => ({
      title: banner.title,
      subtitle: banner.subtitle,
      cta: banner.cta,
      image: banner.image,
    })),
  )

  await Product.insertMany(
    products.map((product) => ({
      name: product.name,
      slug: product.id,
      price: product.price,
      oldPrice: product.oldPrice ?? null,
      image: product.image,
      images: product.images ?? [product.image],
      rating: product.rating ?? 0,
      reviews: product.reviews ?? 0,
      category: product.category,
      description: product.description ?? '',
      stock: product.stock ?? 0,
      colors: product.colors ?? ['Default'],
      sizes: product.sizes ?? ['One size'],
      isNew: Boolean(product.isNew),
      featured: Boolean(product.isFeatured),
    })),
  )

  console.log(`Seeded MarketNest catalog (${CATALOG_VERSION}): ${products.length} products`)
}

const seedData = async () => {
  try {
    await User.collection.dropIndex('username_1')
  } catch (_error) {
    // no-op: index may not exist yet or may already be sparse
  }

  try {
    await User.collection.createIndex({ username: 1 }, { unique: true, sparse: true })
  } catch (_error) {
    // no-op: index is already present and usable
  }

  const adminExists = await User.exists({ email: 'admin@projecty.com' })
  if (!adminExists) {
    const adminPassword = await bcrypt.hash('Admin@123', 10)
    await User.create({
      name: 'Admin User',
      username: 'admin_user',
      email: 'admin@projecty.com',
      password: adminPassword,
      role: 'admin',
    })
  }

  const customerExists = await User.exists({ email: 'customer@projecty.com' })
  if (!customerExists) {
    const customerPassword = await bcrypt.hash('Customer@123', 10)
    await User.create({
      name: 'Demo Customer',
      username: 'customer_user',
      email: 'customer@projecty.com',
      password: customerPassword,
      role: 'customer',
    })
  }

  const hasMarketNestCatalog = await Category.exists({ slug: 'apparel' })
  const productCount = await Product.countDocuments()
  if (!hasMarketNestCatalog || productCount < 30) {
    await seedCatalog()
  }

  const couponCount = await Coupon.countDocuments()
  if (couponCount === 0) {
    await Coupon.insertMany([
      { code: 'WELCOME10', discountType: 'percent', value: 10, active: true },
      { code: 'SAVE10', discountType: 'percent', value: 10, active: true },
    ])
  }

  const orderCount = await Order.countDocuments()
  if (orderCount === 0) {
    const customer = await User.findOne({ email: 'customer@projecty.com' })
    const featuredProduct = await Product.findOne({ featured: true })
    if (customer && featuredProduct) {
      await Order.create({
        user: customer._id,
        items: [{ product: featuredProduct._id, quantity: 1 }],
        total: featuredProduct.price,
        status: 'Processing',
        shippingAddress: { city: 'Mumbai', country: 'India' },
      })
    }
  }
}

module.exports = seedData
