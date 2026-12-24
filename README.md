# LG9 – Brief 33: Warehouse Inventory

A modular **Node.js + Express + MongoDB Atlas (Mongoose)** REST API (with an interactive browser test dashboard) built for **Group LG9 – Brief 33: Warehouse Inventory**.

- **Main Records:** `items`, `bins`
- **Access Rule:** Only supervisors can remove stock
- **Data Rule:** Stock cannot go negative
- **Limit Rule:** A bin has a capacity limit

---

## Group LG9 – 5-Role Ownership Table

| Role | Student Name | Reg. No. | Owns | Files |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Patchigolla Lakshman** | `252U1R9120` | Server setup, MongoDB connection, `.env`, `User` model, register and password hashing | `server.js`, `app.js`, `config/db.js`, `.env.example`, `models/User.js`, `controllers/registerController.js`, `routes/registerRoutes.js` |
| **2** | **Neeradi Pranitha** | `252U1R9110` | Login and JWT token generation | `controllers/loginController.js`, `routes/loginRoutes.js` |
| **3** | **Parimishetti Sri Sai Ram** | `252U1R9119` | Auth middleware and the **Access Rule** (*Only supervisors can remove stock*) | `middleware/authMiddleware.js`, `middleware/accessMiddleware.js` |
| **4** | **Pappireddy Charan Reddy** | `252U1R9118` | CRUD on the main records (`items`, `bins`) and the **Limit Rule** (*A bin has a capacity limit*) | `models/Bin.js`, `models/Item.js`, `controllers/binController.js`, `routes/binRoutes.js`, `controllers/itemController.js`, `routes/itemRoutes.js` |
| **5** | **Patha Srinidhi** | `252U1R9121` | Validation, error handling, Postman tests, README and the **Data Rule** (*Stock cannot go negative*) | `middleware/validationMiddleware.js`, `middleware/errorMiddleware.js`, `postman/LG9_Brief33_Warehouse_Inventory.postman_collection.json`, `README.md` |

---

## Business Rules Implementation

1. **Access Rule (`middleware/accessMiddleware.js`):**
   - `PATCH /api/items/:id/remove-stock` is guarded by `protect` + `requireSupervisor` (and stock-decreasing `PUT /api/items/:id` or non-empty `DELETE /api/items/:id` also checks `req.user.role === 'supervisor'`).
   - Non-supervisor (`staff`) users receive **`403 Forbidden`**: `"Access Rule violation: Only supervisors can remove stock"`.
2. **Limit Rule (`controllers/itemController.js` & `controllers/binController.js`):**
   - Every `Bin` tracks `capacity` (>= 1) and live `currentLoad`.
   - Creating an item, increasing quantity, moving an item across bins, or calling `PATCH /api/items/:id/add-stock` verifies `bin.currentLoad + addedAmount <= bin.capacity`, returning **`400 Bad Request`** on overflow.
   - Lowering a bin's `capacity` below its `currentLoad` is also blocked with **`400 Bad Request`**.
3. **Data Rule (`middleware/validationMiddleware.js` & `controllers/itemController.js`):**
   - Negative initial or updated item quantities (`quantity < 0`) and stock removals exceeding available stock (`item.quantity - amount < 0`) are rejected with **`400 Bad Request`**: `"Data Rule violation: Stock cannot go negative"`.

---

## Project Structure

```text
lg9-brief33-warehouse-inventory/
├── config/
│   └── db.js                                     # Role 1: MongoDB Atlas connection
├── controllers/
│   ├── registerController.js                     # Role 1: Register & bcrypt hashing
│   ├── loginController.js                        # Role 2: Login & JWT signing
│   ├── binController.js                          # Role 4: Bins CRUD & capacity guard
│   └── itemController.js                         # Role 4: Items CRUD, stock ops & Limit Rule
├── middleware/
│   ├── authMiddleware.js                         # Role 3: Bearer JWT verification (protect)
│   ├── accessMiddleware.js                       # Role 3: Supervisor-only Access Rule
│   ├── validationMiddleware.js                   # Role 5: Payload validation & Data Rule
│   └── errorMiddleware.js                        # Role 5: 404 & centralized error handler
├── models/
│   ├── User.js                                   # Role 1: User schema (staff | supervisor)
│   ├── Bin.js                                    # Role 4: Bin schema (capacity, currentLoad)
│   └── Item.js                                   # Role 4: Item schema (sku, quantity, bin ref)
├── postman/
│   └── LG9_Brief33_Warehouse_Inventory.postman_collection.json
├── public/
│   └── index.html                                # Optional interactive UI dashboard
├── routes/
│   ├── registerRoutes.js                         # Role 1: POST /api/auth/register
│   ├── loginRoutes.js                            # Role 2: POST /api/auth/login, GET /api/auth/me
│   ├── binRoutes.js                              # Role 4: /api/bins
│   └── itemRoutes.js                             # Role 4: /api/items
├── scripts/
│   └── verifyCheckpoints.js                      # End-to-end live MongoDB Atlas test runner
├── .env.example
├── .gitignore
├── app.js
├── server.js
├── package.json
└── README.md
```

---

## Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables (`.env`)
Create `.env` from `.env.example`:
```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@cluster0.o7nu0q2.mongodb.net/warehouse_inventory?retryWrites=true&w=majority
JWT_SECRET=your_strong_jwt_secret
JWT_EXPIRES_IN=1d
```

### 3. Start the Server
```bash
# Production
npm start

# Development (auto-reload)
npm run dev
```
- **REST API Base URL:** `http://localhost:5000/api`
- **Health Check:** `http://localhost:5000/api/health`
- **Interactive Dashboard:** `http://localhost:5000`

### 4. Run Automated 5-Role Verification
```bash
npm run verify
```

---

## API Endpoints Reference

| Method | Endpoint | Access | Role | Description |
| :--- | :--- | :--- | :---: | :--- |
| `GET` | `/api/health` | Public | 1 | Health status & active rules |
| `POST` | `/api/auth/register` | Public | 1 | Register `staff` or `supervisor` (hashes password with `bcryptjs`) |
| `POST` | `/api/auth/login` | Public | 2 | Authenticate user & return signed JWT |
| `GET` | `/api/auth/me` | Bearer JWT | 2 & 3 | Return current logged-in user |
| `GET` | `/api/bins` | Bearer JWT | 4 | List all warehouse bins |
| `POST` | `/api/bins` | Bearer JWT | 4 | Create a bin (`code`, `zone`, `capacity`) |
| `GET` | `/api/bins/:id` | Bearer JWT | 4 | Get bin details + items inside the bin |
| `PUT` | `/api/bins/:id` | Bearer JWT | 4 | Update bin (enforces Limit Rule against `currentLoad`) |
| `DELETE` | `/api/bins/:id` | Bearer JWT | 4 | Delete an empty bin |
| `GET` | `/api/items` | Bearer JWT | 4 | List all items (populates `bin`) |
| `POST` | `/api/items` | Bearer JWT | 4 & 5 | Create item (enforces **Limit Rule** & **Data Rule**) |
| `GET` | `/api/items/:id` | Bearer JWT | 4 | Get single item |
| `PUT` | `/api/items/:id` | Bearer JWT | 4 & 5 | Update item / move bin (enforces **Access**, **Limit** & **Data** rules) |
| `PATCH` | `/api/items/:id/add-stock` | Bearer JWT | 4 | Increase item stock (`{ "amount": 10 }`, enforces **Limit Rule**) |
| `PATCH` | `/api/items/:id/remove-stock` | **Supervisor JWT** | 3, 4 & 5 | Decrease item stock (`{ "amount": 5 }`, enforces **Access Rule** & **Data Rule**) |
| `DELETE` | `/api/items/:id` | Bearer JWT | 4 | Delete item & release `bin.currentLoad` |

---

## Running Postman Tests

1. Open **Postman** and click **Import**.
2. Select `postman/LG9_Brief33_Warehouse_Inventory.postman_collection.json`.
3. Ensure the server is running on `http://localhost:5000` (or update the `baseUrl` collection variable).
4. Click **Run Collection** to execute all 12 automated requests verifying Roles 1–5 and all 3 business rules.
