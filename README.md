# Secure Warehouse Inventory Management System (LG9 – Brief 33)

**Live Deployed Website:** https://lg9-brief33-warehouse-inventory.vercel.app

A complete, viva-ready **Node.js + Express + MongoDB Atlas (Mongoose)** web application built for **Learning Group 9 (LG9 – Brief 33)** in **Backend Development Fundamentals (BDF)**.

The system provides stateless JWT authentication, role-based access control (`admin` and `storekeeper`), server-enforced business rules for warehouses and inventory items, streaming CSV export, file-based unexpected error logging, a clean responsive HTML/CSS/JS frontend, and an automated self-cleaning Postman test collection.

---

## Features

- **JWT Authentication & Role Separation:**
  - `POST /api/auth/register` always registers new accounts as `storekeeper` (ignoring any `role` field sent by the client) and hashes passwords with `bcryptjs` (`genSalt(10)`).
  - `npm run seed:admin` creates the initial `admin` account from `.env` (idempotent if the admin email already exists).
  - `POST /api/auth/login` verifies credentials with `bcrypt.compare` and issues a signed JWT containing `{ id, role }`.
- **Server-Enforced Business Rules:**
  - **Access Rule:** Only `admin` can create, update, or delete warehouses and delete items (`403` otherwise).
  - **Data Rule:** Stock can never go below `0` (enforced via one atomic `findOneAndUpdate` with `$inc` and a `$gte` guard) and every `SKU` is unique (`409` on duplicate).
  - **Limit Rule:** Each warehouse can hold at most **5 different items** (`MAX_ITEMS_PER_WAREHOUSE = 5`, enforced on both item creation and moving an item to another warehouse).
- **Security & Validation:**
  - Type validation on body and query strings prevents MongoDB operator injection (`$ne`, `$gt`, etc.).
  - Regex special characters are escaped in search queries, and only whitelisted sort fields (`name`, `quantity`, `unitPrice`, `createdAt`) are allowed.
  - Unexpected `500` errors are logged safely to `logs/error.log` (never logging passwords, tokens, or request bodies) without exposing internal details to clients.
- **Streaming CSV Export:**
  - `GET /api/items/export/csv` streams items directly from a Mongoose cursor through a custom `Transform` stream (`stream.pipeline`), escaping commas/quotes/newlines and neutralising formula injection (`=`, `+`, `-`, `@`).
- **Simple, Clean Responsive Frontend:**
  - Plain HTML, CSS, and JavaScript served from `public/` (`index.html` and `dashboard.html`).
  - Stores JWT in `sessionStorage`, redirects on `401`, renders all user data safely via `textContent` (never raw `innerHTML`), and shows `"X / 5 items"` capacity per warehouse.

---

## Tech Stack

- **Runtime:** Node.js 18+ (CommonJS)
- **Backend:** Express `^4`, Mongoose `^8`, `bcryptjs ^2.4.3`, `jsonwebtoken`, `dotenv`
- **Dev Tooling:** `nodemon`, Postman Collection v2.1
- **Database:** MongoDB Atlas
- **Frontend:** Plain HTML5, CSS3, Vanilla JavaScript

---

## MongoDB Atlas Setup

1. Sign in to [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) and create a free M0 cluster.
2. Under **Database Access**, create a database user with **Read and write to any database** permissions.
3. Under **Network Access**, add your current IP address (or `0.0.0.0/0` for development testing).
4. Click **Connect → Drivers** on your cluster and copy the connection string (`mongodb+srv://...`). Include a database name such as `warehouse_db` before `?retryWrites=true&w=majority`.

---

## Environment Setup (`.env`)

Copy `.env.example` to `.env` in the project root and fill in your values:

```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@cluster0.example.mongodb.net/warehouse_db?retryWrites=true&w=majority
JWT_SECRET=replace_with_a_strong_random_secret
JWT_EXPIRES_IN=1d
ADMIN_NAME=Warehouse Admin
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=replace_with_secure_password
```

> `.env` and `logs/` are listed in `.gitignore` so secrets and runtime error logs are never committed to Git.

---

## Install, Seed Admin, and Run Commands

```bash
# 1. Install dependencies
npm install

# 2. Seed the initial admin account from .env (safe to run multiple times)
npm run seed:admin

# 3. Run in development mode with nodemon
npm run dev

# 4. Or run in standard production mode
npm start
```

Open `http://localhost:5000` in your browser to use the login/register screen and inventory dashboard.

---

## API Endpoints

All `/api/warehouses` and `/api/items` endpoints (plus `GET /api/auth/me`) require `Authorization: Bearer <token>`.

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a new `storekeeper` (ignores client `role`; `409` on duplicate email) |
| `POST` | `/api/auth/login` | Public | Authenticate user and return `{ token, user }` (`401` on invalid credentials) |
| `GET` | `/api/auth/me` | Any logged-in user | Return the currently authenticated user |
| `POST` | `/api/warehouses` | **Admin** | Create a new warehouse |
| `GET` | `/api/warehouses` | Any logged-in user | List all warehouses (includes `itemCount`) |
| `GET` | `/api/warehouses/:id` | Any logged-in user | Get one warehouse by ID |
| `PUT` | `/api/warehouses/:id` | **Admin** | Update warehouse details |
| `DELETE` | `/api/warehouses/:id` | **Admin** | Delete an empty warehouse (`400` if it still holds items) |
| `POST` | `/api/items` | Any logged-in user | Create an item (enforces **Data Rule** & **Limit Rule**) |
| `GET` | `/api/items` | Any logged-in user | List items (`warehouseId`, `category`, `search`, `sort`, `order`); populates warehouse name |
| `GET` | `/api/items/export/csv` | Any logged-in user | Stream items as a CSV file (defined before `/:id`) |
| `GET` | `/api/items/:id` | Any logged-in user | Get one item by ID |
| `PUT` | `/api/items/:id` | Any logged-in user | Update `name`, `category`, `unitPrice`, or `warehouseId` (rejects `sku` & `quantity` with `400`; enforces **Limit Rule** on move) |
| `PATCH` | `/api/items/:id/stock` | Any logged-in user | Atomically adjust stock by `{ "change": 5 }` or `{ "change": -3 }` (**Data Rule**) |
| `DELETE` | `/api/items/:id` | **Admin** | Delete an item (**Access Rule**) |

---

## The Three Business Rules

1. **Access Rule (`middleware/authMiddleware.js`):**
   - Only `admin` users can create, update, or delete warehouses (`POST/PUT/DELETE /api/warehouses`) and delete items (`DELETE /api/items/:id`).
   - Storekeepers attempting those actions receive `403 Forbidden`.
2. **Data Rule (`middleware/validateRequest.js` & `controllers/itemController.js`):**
   - Item quantity can never be negative (`400 Bad Request`) and every SKU is unique (`409 Conflict`).
   - Stock updates (`PATCH /api/items/:id/stock`) execute a single atomic `Item.findOneAndUpdate` using `$inc` and a `{ quantity: { $gte: -change } }` guard, returning `404` if the item does not exist and `400` if stock would drop below zero.
3. **Limit Rule (`controllers/itemController.js`):**
   - A warehouse can store at most `MAX_ITEMS_PER_WAREHOUSE = 5` items, checked via `Item.countDocuments`.
   - Adding a 6th item—or moving an item into a warehouse that already has 5 items—returns `400 Bad Request` with: `"Limit Rule: <warehouse name> already holds 5 items"`.

---

## Folder Structure

```text
lg9-brief33-warehouse-inventory/
├── config/
│   └── db.js                      # MongoDB Atlas connection (exits 1 on failure)
├── controllers/
│   ├── authController.js          # Register (storekeeper), login (JWT), getMe
│   ├── warehouseController.js     # Warehouse CRUD & non-empty delete check
│   └── itemController.js          # Item CRUD, Limit Rule, atomic stock & CSV stream
├── middleware/
│   ├── authMiddleware.js          # protect (401) & authorizeRoles('admin') (403)
│   ├── validateRequest.js         # Type & payload validation, NoSQL injection defense
│   └── errorHandler.js            # Global JSON error handler (400, 409, 500)
├── models/
│   ├── User.js                    # User schema + bcrypt pre-save hashing
│   ├── Warehouse.js               # Warehouse schema
│   └── Item.js                    # Item schema (refs Warehouse & User)
├── postman/
│   └── LG9_Warehouse_Inventory.json
├── public/
│   ├── css/
│   │   └── style.css              # Clean responsive stylesheet
│   ├── js/
│   │   ├── auth.js                # Login & registration logic
│   │   └── dashboard.js           # Dashboard CRUD, filters, stock & CSV download
│   ├── index.html                 # Login & register page
│   └── dashboard.html             # Inventory management dashboard
├── routes/
│   ├── authRoutes.js              # /api/auth routes
│   ├── warehouseRoutes.js         # /api/warehouses routes
│   └── itemRoutes.js              # /api/items routes (/export/csv before /:id)
├── scripts/
│   └── seedAdmin.js               # Creates initial admin from .env
├── utils/
│   ├── csvTransform.js            # Custom Transform stream for safe CSV rows
│   └── logger.js                  # Appends unexpected errors to logs/error.log
├── logs/                          # Created automatically at runtime (git-ignored)
├── .env.example
├── .gitignore
├── app.js
├── server.js
├── package.json
└── README.md
```

---

## Running the Postman Collection

1. Make sure you have run `npm run seed:admin` and started the server (`npm start` or `npm run dev`).
2. Open **Postman** and click **Import**, then select `postman/LG9_Warehouse_Inventory.json`.
3. Open the imported collection's **Variables** tab and fill in:
   - `adminEmail` — the `ADMIN_EMAIL` from your `.env`
   - `adminPassword` — the `ADMIN_PASSWORD` from your `.env`
   - `baseUrl` — defaults to `http://localhost:5000` (or your live deployed URL)
4. Click **Run** to open the Postman Collection Runner and run all requests in order.
   - Each run generates unique timestamped names, verifies every positive and negative test case (`TC-CRUD-01` to `TC-CRUD-06`, `TC-LIMIT-01`, `TC-LIMIT-02`, Access Rule `403`, Data Rule `400`/`409`, search/filter/sort, and CSV export), and automatically deletes the test items and warehouses at the end.

### Postman Verification Screenshots

#### 1. Postman Collection Runner — All 37 / 37 Requests & 45 Assertions Passed
![Postman Collection Runner - 37 of 37 Requests Passed](./docs/screenshots/postman-collection-runner.png)

#### 2. `TC-CRUD-01`: Admin Creates Warehouse (`POST /api/warehouses` → `201 Created`)
![Postman TC-CRUD-01 Admin Creates Warehouse](./docs/screenshots/postman-tc-crud-01.png)

#### 3. `TC-LIMIT-01`: Limit Rule Rejects 6th Item in Warehouse (`POST /api/items` → `400 Bad Request`)
![Postman TC-LIMIT-01 6th Item Rejected](./docs/screenshots/postman-tc-limit-01.png)

#### 4. Server-Side Access Rule (`403`) & Data Rule (`400` / `409`) Verification
![Postman Access Rule and Data Rule Responses](./docs/screenshots/postman-business-rules.png)

---

## Dashboard UI Preview

![Secure Warehouse Inventory Dashboard](./docs/screenshots/dashboard-overview.png)

---

## Cloud Deployment (Vercel / Render)

This repository includes `vercel.json` and `api/index.js` so both the static `public/` frontend and the Express `/api/*` endpoints deploy together as one live web application:

- **Environment Variables Required on Host:**
  - `MONGO_URI`
  - `JWT_SECRET`
  - `JWT_EXPIRES_IN` (e.g. `1d`)
  - `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`

---

## Future Improvements

- **Closing the Simultaneous-Request Gap in the Limit Rule:** The current Limit Rule runs `countDocuments` and then inserts the item (`count-then-insert`). Two simultaneous requests arriving when a warehouse holds 4 items could both read `4` and both insert, resulting in 6 items. In a production system, this race condition can be closed using a **MongoDB multi-document transaction** around the count and insert, or by storing an `itemCount` field on the `Warehouse` document updated atomically with `findOneAndUpdate({ _id, itemCount: { $lt: 5 } }, { $inc: { itemCount: 1 } })`.
- **Pagination:** Add `?page=` and `?limit=` pagination to `GET /api/items` for large inventories.
- **Stock Movement Audit Log:** Record every `PATCH /api/items/:id/stock` adjustment in a dedicated `StockHistory` collection with user ID, timestamp, previous quantity, and delta.
