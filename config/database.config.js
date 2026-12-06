const mongoose = require("mongoose");

module.exports.connect = async () => {
  const uri = process.env.DATABASE;
  if (!uri) throw new Error("Thiếu biến DATABASE trong .env.");
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  return mongoose.connection;
};
