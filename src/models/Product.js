const mongoose = require('mongoose')

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    price: { type: Number, required: true },
    oldPrice: { type: Number, default: null },
    image: { type: String, default: '' },
    images: { type: [String], default: [] },
    rating: { type: Number, default: 0 },
    reviews: { type: Number, default: 0 },
    category: { type: String, required: true },
    description: { type: String, default: '' },
    stock: { type: Number, default: 0 },
    colors: { type: [String], default: ['Default'] },
    sizes: { type: [String], default: ['One size'] },
    isNew: { type: Boolean, default: false },
    featured: { type: Boolean, default: false },
  },
  { timestamps: true, suppressReservedKeysWarning: true },
)

module.exports = mongoose.model('Product', productSchema)
