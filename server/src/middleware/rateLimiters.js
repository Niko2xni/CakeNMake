const rateLimit = require('express-rate-limit');

const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 400,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    code: 'RATE_LIMITED',
    message: 'Too many requests. Please try again later.',
  },
});

const strictPublicRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    code: 'RATE_LIMITED',
    message: 'Too many requests. Please try again later.',
  },
});

module.exports = { apiRateLimiter, strictPublicRateLimiter };
