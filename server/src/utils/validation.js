const mongoose = require('mongoose');

const isValidObjectIdString = (value) =>
  typeof value === 'string' && mongoose.isValidObjectId(value);

module.exports = { isValidObjectIdString };
