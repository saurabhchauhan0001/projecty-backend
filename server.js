require('dotenv').config()
const express = require('express')
const cors = require('cors')
const morgan = require('morgan')
const connectDB = require('./src/config/db')
const seedData = require('./src/seed')

const app = express()
const PORT = Number(process.env.PORT) || 5001
const defaultOrigins = ['http://localhost:5173', 'http://localhost:5174']
const envOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)
const allowedOrigins = new Set([...defaultOrigins, ...envOrigins])

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true)
      return
    }

    callback(new Error(`Origin ${origin} is not allowed by CORS`))
  },
  credentials: true,
}

app.use(cors(corsOptions))
app.options('*', cors(corsOptions))
app.use(express.json())
app.use(morgan('dev'))

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', message: 'Project Y API is running' })
})

app.use('/api/auth', require('./src/routes/authRoutes'))
app.use('/api/products', require('./src/routes/productRoutes'))
app.use('/api/orders', require('./src/routes/orderRoutes'))
app.use('/api/admin', require('./src/routes/adminRoutes'))
app.use('/api/cart', require('./src/routes/cartRoutes'))
app.use('/api/coupons', require('./src/routes/couponRoutes'))

const startServer = async () => {
  const listenWithFallback = (port) =>
    new Promise((resolve, reject) => {
      const server = app.listen(port, () => {
        console.log(`Server running on http://localhost:${port}`)
        resolve(server)
      })

      server.on('error', (error) => {
        if (error.code === 'EADDRINUSE') {
          const nextPort = Number(port) + 1
          console.warn(`Port ${port} is busy, retrying on ${nextPort}`)
          resolve(listenWithFallback(nextPort))
          return
        }

        reject(error)
      })
    })

  await listenWithFallback(PORT)

  const dbConnected = await connectDB()

  if (dbConnected) {
    await seedData()
  } else {
    console.warn('Server is running without MongoDB. Auth uses the temporary development store until MongoDB connects.')
  }
}

startServer().catch((error) => {
  console.error('Failed to start server:', error)
  process.exit(1)
})
