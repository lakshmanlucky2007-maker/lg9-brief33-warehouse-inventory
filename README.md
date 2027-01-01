# LG9 – Brief 33: Warehouse Inventory API

RESTful API and lightweight web dashboard built with **Node.js**, **Express**, **MongoDB Atlas**, **Mongoose**, **JWT**, and **bcryptjs**.

- **Live Website:** https://lg9-brief33-warehouse-inventory.vercel.app
- **GitHub Repository:** https://github.com/lakshmanlucky2007-maker/lg9-brief33-warehouse-inventory

## Group Members (LG9)

| Role | Student Name | Reg. Number | Work Contributed |
| :--- | :--- | :--- | :--- |
| **1** | Patchigolla Lakshman | `252U1R9120` | Server setup, MongoDB connection, `.env`, `User` model, register and password hashing |
| **2** | Neeradi Pranitha | `252U1R9110` | Login and JWT token generation |
| **3** | Parimishetti Sri Sai Ram | `252U1R9119` | Auth middleware (`authenticateToken`, `authorizeRole`) and the Access Rule |
| **4** | Pappireddy Charan Reddy | `252U1R9118` | CRUD on Warehouses & Items, and the Limit Rule (max 5 items per warehouse) |
| **5** | Patha Srinidhi | `252U1R9121` | Validation, centralized error handling, Postman/Newman tests, README, and the Data Rule |

## Business Rules

- **Access Rule:** Only the `admin` role (our supervisor) can **remove stock**, add/update/delete warehouses, and delete items (`403 Forbidden` for `storekeeper`). A storekeeper can only add stock. Registering as `admin` requires the secret `ADMIN_KEY` from `.env` (`403` without it). All warehouse and item routes require a valid JWT (`401 Unauthorized` without a token).
- **Data Rule:** Item `quantity` can never go negative and every `sku` must be unique (`409 Conflict` on duplicate SKU). Stock updates (`PATCH /api/items/:id/stock`) use an atomic `findOneAndUpdate` with `$inc` and a `$gte` guard so stock never drops below `0`.
- **Limit Rule:** A warehouse can hold at most **5 items** (`MAX_ITEMS_PER_WAREHOUSE = 5`). Adding a 6th item or moving an item into a full warehouse returns `400 Bad Request`. Warehouses that still contain items cannot be deleted (`400 Bad Request`).

## Folder Structure

```text
lg9-brief33-warehouse-inventory/
├── config/
│   └── db.js                              # MongoDB connection using Mongoose
├── controllers/
│   ├── authController.js                  # Register, login, and current user (/me)
│   ├── warehouseController.js             # Warehouse CRUD (Admin write protection)
│   └── itemController.js                  # Item CRUD, Limit Rule, and atomic Data Rule
├── middlewares/
│   ├── authenticateToken.js               # Verifies Bearer JWT token
│   ├── authorizeRole.js                   # Checks user role (Access Rule)
│   └── errorHandler.js                    # Centralized JSON error handler
├── models/
│   ├── User.js                            # User schema (storekeeper / admin)
│   ├── Warehouse.js                       # Warehouse schema
│   └── Item.js                            # Item schema with Warehouse & User refs
├── routes/
│   ├── authRoutes.js                      # /api/auth routes
│   ├── warehouseRoutes.js                 # /api/warehouses routes
│   └── itemRoutes.js                      # /api/items routes
├── public/                                # Simple HTML, CSS & JS dashboard
│   ├── index.html
│   ├── dashboard.html
│   ├── css/style.css
│   └── js/ (auth.js, dashboard.js)
├── postman/
│   └── warehouse.postman_collection.json  # Automated 45-request Postman/Newman suite
├── server.js                              # Express entry point
├── package.json
├── .env.example
└── README.md
```

## Setup & Run Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Create `.env` from `.env.example`:**
   ```env
   PORT=5000
   MONGO_URI=your_mongodb_connection_string
   JWT_SECRET=your_random_secret_key
   ADMIN_KEY=your_secret_admin_key
   NODE_ENV=development
   ```
3. **Start the server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:5000` in your browser or test endpoints at `http://localhost:5000/api`.

4. **Run automated Postman tests with Newman:**
   ```bash
   npx newman@6.2.1 run postman/warehouse.postman_collection.json --env-var adminKey=YOUR_ADMIN_KEY
   ```
   Use the same value as `ADMIN_KEY` in your `.env`.

## API Endpoints

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a user (`storekeeper` by default; `admin` needs the secret `adminKey`) |
| `POST` | `/api/auth/login` | Public | Login and receive a JWT Bearer token |
| `GET` | `/api/auth/me` | Authenticated | Return logged-in user details |
| `GET` | `/api/warehouses` | Authenticated | List all warehouses with item counts |
| `GET` | `/api/warehouses/:id` | Authenticated | Get a single warehouse by ID |
| `POST` | `/api/warehouses` | Admin | Add a new warehouse (**Access Rule**) |
| `PUT` | `/api/warehouses/:id` | Admin | Update warehouse details (**Access Rule**) |
| `DELETE` | `/api/warehouses/:id` | Admin | Delete an empty warehouse (**Access Rule**) |
| `GET` | `/api/items` | Authenticated | List items (filter by `warehouseId`, `category`, `search`) |
| `GET` | `/api/items/:id` | Authenticated | Get a single item by ID |
| `POST` | `/api/items` | Authenticated | Add an item (**Limit Rule**: max 5/warehouse, **Data Rule**) |
| `PUT` | `/api/items/:id` | Authenticated | Update item details or move warehouse (**Limit Rule**) |
| `PATCH` | `/api/items/:id/stock` | Authenticated | Add stock (anyone) / remove stock (**admin only**), never `< 0` (**Access + Data Rule**) |
| `DELETE` | `/api/items/:id` | Admin | Delete an item (**Access Rule**) |

## Screenshots

### Web Dashboard
![Dashboard Overview](docs/screenshots/dashboard-overview.png)

### Postman & Newman Verification
![Newman Test Summary](docs/screenshots/newman-summary.png)

## Limitations & Future Improvements

- **Concurrent Item Insertion (Limit Rule):** `Item.countDocuments()` followed by `Item.create()` checks the 5-item cap across two database calls, so two simultaneous requests when a warehouse holds 4 items could both pass before inserting. In production, this can be closed using a MongoDB multi-document transaction or an atomic item counter field on the `Warehouse` document.
- **Pagination & Audit Trail:** Adding `page`/`limit` pagination on `GET /api/items` and a stock-history log collection for full auditability.
