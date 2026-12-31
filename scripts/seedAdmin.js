// Seeds the initial admin user from .env if that email does not already exist
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');

const seedAdmin = async () => {
  const { MONGO_URI, ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

  if (!MONGO_URI || !ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    console.error('Missing MONGO_URI, ADMIN_NAME, ADMIN_EMAIL or ADMIN_PASSWORD in .env');
    process.exit(1);
  }

  if (ADMIN_PASSWORD.length < 6) {
    console.error('ADMIN_PASSWORD must be at least 6 characters');
    process.exit(1);
  }

  try {
    await mongoose.connect(MONGO_URI);
    const normalizedEmail = ADMIN_EMAIL.trim().toLowerCase();

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      console.log(`Admin account already exists (${normalizedEmail}). No changes made.`);
      await mongoose.disconnect();
      process.exit(0);
    }

    await User.create({
      name: ADMIN_NAME.trim(),
      email: normalizedEmail,
      password: ADMIN_PASSWORD,
      role: 'admin',
    });

    console.log(`Admin account created successfully (${normalizedEmail}).`);
    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error(`Seed Admin Error: ${error.message}`);
    process.exit(1);
  }
};

seedAdmin();
