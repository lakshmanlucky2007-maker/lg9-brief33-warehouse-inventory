/**
 * LG9 – Brief 33: Warehouse Inventory
 * Automated Live Verification across Roles 1–5 against MongoDB Atlas
 */

require('dotenv').config({ quiet: true });
const http = require('http');
const mongoose = require('mongoose');
const app = require('../app');
const connectDB = require('../config/db');
const User = require('../models/User');
const Bin = require('../models/Bin');
const Item = require('../models/Item');

const assert = (condition, label) => {
  if (!condition) {
    throw new Error(`Assertion failed: ${label}`);
  }
  console.log(`  [PASS] ${label}`);
};

const request = async (baseUrl, path, { method = 'GET', token, body } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json();
  return { status: res.status, data };
};

const run = async () => {
  const runId = Date.now();
  const createdUserIds = [];
  const createdBinIds = [];
  const createdItemIds = [];
  let server;

  try {
    console.log('=== LG9 Brief 33: Connecting to MongoDB Atlas ===');
    await connectDB();

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;
    console.log(`=== Test server listening on ${baseUrl} ===\n`);

    // ------------------------------------------------------------------------
    // Checkpoint 1 (Role 1 - Patchigolla Lakshman): Server, DB, Register & Hash
    // ------------------------------------------------------------------------
    console.log('Checkpoint 1 (Role 1): Server health, Registration & bcrypt hashing');
    const health = await request(baseUrl, '/api/health');
    assert(health.status === 200 && health.data.success === true, 'GET /api/health returns 200 OK');

    const loginPageRes = await fetch(`${baseUrl}/login`);
    assert(loginPageRes.status === 200, 'GET /login serves login.html (200 OK)');
    const registerPageRes = await fetch(`${baseUrl}/register`);
    assert(registerPageRes.status === 200, 'GET /register serves register.html (200 OK)');

    const staffEmail = `staff_${runId}@lg9test.com`;
    const supEmail = `supervisor_${runId}@lg9test.com`;

    const regStaff = await request(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Test Staff', email: staffEmail, password: 'Password123', role: 'staff' },
    });
    assert(regStaff.status === 201, 'POST /api/auth/register creates staff user (201)');
    createdUserIds.push(regStaff.data.data.id);

    const regSup = await request(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: { name: 'Test Supervisor', email: supEmail, password: 'Password123', role: 'supervisor' },
    });
    assert(regSup.status === 201, 'POST /api/auth/register creates supervisor user (201)');
    createdUserIds.push(regSup.data.data.id);

    const dbStaff = await User.findById(regStaff.data.data.id).select('+password');
    assert(
      dbStaff && dbStaff.password.startsWith('$2') && dbStaff.password !== 'Password123',
      'Password is stored hashed with bcryptjs in MongoDB Atlas'
    );

    // ------------------------------------------------------------------------
    // Checkpoint 2 (Role 2 - Neeradi Pranitha): Login & JWT Token
    // ------------------------------------------------------------------------
    console.log('\nCheckpoint 2 (Role 2): Login & JWT token generation');
    const badLogin = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: staffEmail, password: 'WrongPassword' },
    });
    assert(badLogin.status === 401, 'Invalid password rejected with 401');

    const staffLogin = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: staffEmail, password: 'Password123' },
    });
    assert(staffLogin.status === 200 && staffLogin.data.token, 'Staff login returns signed JWT');
    const staffToken = staffLogin.data.token;

    const supLogin = await request(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: { email: supEmail, password: 'Password123' },
    });
    assert(supLogin.status === 200 && supLogin.data.token, 'Supervisor login returns signed JWT');
    const supToken = supLogin.data.token;

    // ------------------------------------------------------------------------
    // Checkpoint 3 (Role 3 - Parimishetti Sri Sai Ram): Auth Middleware & Access Rule
    // ------------------------------------------------------------------------
    console.log('\nCheckpoint 3 (Role 3): Auth middleware (401/200) & Supervisor Access Rule (403)');
    const unauthBins = await request(baseUrl, '/api/bins');
    assert(unauthBins.status === 401, 'Unauthenticated GET /api/bins blocked with 401');

    const authMe = await request(baseUrl, '/api/auth/me', { token: staffToken });
    assert(authMe.status === 200 && authMe.data.data.role === 'staff', 'Authenticated GET /api/auth/me returns 200');

    // ------------------------------------------------------------------------
    // Checkpoint 4 (Role 4 - Pappireddy Charan Reddy): Bins & Items CRUD + Limit Rule
    // ------------------------------------------------------------------------
    console.log('\nCheckpoint 4 (Role 4): Bins & Items CRUD + Bin Capacity Limit Rule');
    const binCreate = await request(baseUrl, '/api/bins', {
      method: 'POST',
      token: supToken,
      body: { code: `BIN-${runId}`, zone: 'Zone A', description: 'Verify Rack', capacity: 50 },
    });
    assert(binCreate.status === 201 && binCreate.data.data.capacity === 50, 'POST /api/bins creates bin with capacity 50');
    const binId = binCreate.data.data._id;
    createdBinIds.push(binId);

    const itemCreate = await request(baseUrl, '/api/items', {
      method: 'POST',
      token: staffToken,
      body: {
        name: 'Hydraulic Valve',
        sku: `SKU-${runId}`,
        category: 'Hardware',
        quantity: 30,
        unit: 'pcs',
        bin: binId,
      },
    });
    assert(
      itemCreate.status === 201 && itemCreate.data.data.bin.currentLoad === 30,
      'POST /api/items creates item (qty 30) and syncs bin currentLoad to 30'
    );
    const itemId = itemCreate.data.data._id;
    createdItemIds.push(itemId);

    const overflowAdd = await request(baseUrl, `/api/items/${itemId}/add-stock`, {
      method: 'PATCH',
      token: staffToken,
      body: { amount: 25 },
    });
    assert(
      overflowAdd.status === 400 && overflowAdd.data.message.includes('Limit Rule'),
      'Limit Rule blocks adding 25 units to 30/50 bin with 400'
    );

    const validAdd = await request(baseUrl, `/api/items/${itemId}/add-stock`, {
      method: 'PATCH',
      token: staffToken,
      body: { amount: 15 },
    });
    assert(
      validAdd.status === 200 && validAdd.data.data.quantity === 45 && validAdd.data.data.bin.currentLoad === 45,
      'PATCH /add-stock adds 15 units within capacity (45/50)'
    );

    // Role 3 Access Rule test on stock removal
    const staffRemove = await request(baseUrl, `/api/items/${itemId}/remove-stock`, {
      method: 'PATCH',
      token: staffToken,
      body: { amount: 5 },
    });
    assert(
      staffRemove.status === 403 && staffRemove.data.message.includes('Only supervisors can remove stock'),
      'Access Rule blocks staff from PATCH /remove-stock with 403 Forbidden'
    );

    const supRemove = await request(baseUrl, `/api/items/${itemId}/remove-stock`, {
      method: 'PATCH',
      token: supToken,
      body: { amount: 10 },
    });
    assert(
      supRemove.status === 200 && supRemove.data.data.quantity === 35 && supRemove.data.data.bin.currentLoad === 35,
      'Supervisor removes 10 units successfully (remaining 35/50)'
    );

    // ------------------------------------------------------------------------
    // Checkpoint 5 (Role 5 - Patha Srinidhi): Validation, Error Handling & Data Rule
    // ------------------------------------------------------------------------
    console.log('\nCheckpoint 5 (Role 5): Validation, Error Handling & Non-Negative Stock Data Rule');
    const negCreate = await request(baseUrl, '/api/items', {
      method: 'POST',
      token: supToken,
      body: { name: 'Bad Item', sku: `NEG-${runId}`, quantity: -5, bin: binId },
    });
    assert(
      negCreate.status === 400 && negCreate.data.message.includes('Stock cannot go negative'),
      'Data Rule blocks negative initial item quantity (-5) with 400'
    );

    const negRemove = await request(baseUrl, `/api/items/${itemId}/remove-stock`, {
      method: 'PATCH',
      token: supToken,
      body: { amount: 100 },
    });
    assert(
      negRemove.status === 400 && negRemove.data.message.includes('Stock cannot go negative'),
      'Data Rule blocks removing 100 units when only 35 are available with 400'
    );

    const invalidIdRes = await request(baseUrl, '/api/items/not-a-valid-objectid', {
      token: supToken,
    });
    assert(invalidIdRes.status === 400, 'Invalid MongoDB ObjectId handled cleanly with 400');

    const unknownRoute = await request(baseUrl, '/api/unknown-endpoint');
    assert(unknownRoute.status === 404, 'Unknown route handled cleanly with 404 JSON response');

    // Full CRUD Delete cleanup verification
    const delItem = await request(baseUrl, `/api/items/${itemId}`, {
      method: 'DELETE',
      token: supToken,
    });
    assert(delItem.status === 200, 'DELETE /api/items/:id deletes item and frees bin load');
    createdItemIds.pop();

    const binAfterDelete = await request(baseUrl, `/api/bins/${binId}`, { token: supToken });
    assert(binAfterDelete.data.data.currentLoad === 0, 'Bin currentLoad restored to 0 after item deletion');

    const delBin = await request(baseUrl, `/api/bins/${binId}`, {
      method: 'DELETE',
      token: supToken,
    });
    assert(delBin.status === 200, 'DELETE /api/bins/:id deletes empty bin');
    createdBinIds.pop();

    console.log('\nALL 5 ROLE CHECKPOINTS & 3 BUSINESS RULES PASSED AGAINST MONGODB ATLAS!');
  } finally {
    // Cleanup temporary test records
    if (mongoose.connection.readyState === 1) {
      if (createdItemIds.length) await Item.deleteMany({ _id: { $in: createdItemIds } });
      if (createdBinIds.length) await Bin.deleteMany({ _id: { $in: createdBinIds } });
      if (createdUserIds.length) await User.deleteMany({ _id: { $in: createdUserIds } });
      await mongoose.connection.close();
    }
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  }
};

run().catch((err) => {
  console.error('\n[VERIFY FAILED]', err.message);
  process.exit(1);
});
