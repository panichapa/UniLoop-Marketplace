# CSS326 Final Project – UniLoop (campus second-hand marketplace)

Students sell used items to other students, meet on campus for pickup and pay in person.
Same structure as the Lab 6–11 starters: `server.js` → `routes/` → `controllers/`, one `db.js` pool, settings in `.env`.

## 1. Set up the database (MySQL Workbench)
Run these files in order (whole file each time). Keep the `DELIMITER //` lines.

| Order | File | What it does |
|---|---|---|
| 1 | `sql/uniloop_setup.sql` | creates a fresh `uniloop` database: 6 tables, 6 foreign keys, demo data |
| 2 | `sql/uniloop_routines.sql` | 2 stored procedures + 2 triggers |
| 3 (optional) | `sql/uniloop_app_user.sql` | Lab 10 least-privilege login `uniloop_app` (SELECT/INSERT/UPDATE/DELETE/EXECUTE only) |

```
users(user_id, display_name, email, password_hash, role, account_status, verified_at, created_at)
categories(category_id, name, description, is_active)
products(product_id, seller_id→users, category_id→categories, title, description, price,
         condition_label, pickup_location, status, created_at)
orders(order_id, buyer_id→users, product_id→products, agreed_price, meeting_location, meeting_at, status,
       buyer_confirmed_at, seller_confirmed_at, completed_at, cancelled_at, created_at)
reviews(review_id, order_id→orders UNIQUE, rating, comment, created_at)
product_images(image_id, product_id→products ON DELETE CASCADE, file_name, created_at)
```

## 2. Run the web app
```bash
npm install
npm run dev                 # http://localhost:3000
```
Copy `.env.example` to **`.env`**, set `DB_USER` / `DB_PASS` to your own MySQL login and
`SESSION_SECRET` to any long random text. `db.js` reads its settings from `.env`.

| Demo account | Password | Role |
|---|---|---|
| tester.user@university.ac.th | UniLoopUser#2026 | User |
| tester.admin@university.ac.th | UniLoopAdmin#2026 | Admin |
| tester.developer@university.ac.th | UniLoopDev#2026 | Developer |
| tester.seller@university.ac.th | UniLoopSeller#2026 | User (owns the 4 demo listings) |

## 3. Roles
| Can… | User | Admin | Developer |
|---|---|---|---|
| buy, sell, own orders, own reviews | ✓ | ✓ | ✓ |
| edit/delete any listing, delete any review | – | ✓ | ✓ |
| manage categories, verify / suspend Users | – | ✓ | ✓ |
| change an Admin, assign roles, open the Database page | – | – | ✓ |

Checked on the server in `middleware/auth.js` (`requireLogin`, `requireStaff`, `requireDeveloper`)
and in the controllers for "owner or staff" rules. `access.html` lets you test each rule live.

## 4. API
| Method | Route | Who |
|---|---|---|
| GET / POST | `/api/me` · `/api/register` · `/api/login` · `/api/logout` | – |
| PATCH / DELETE | `/api/profile` | signed in |
| GET | `/api/products?q=&category=&sort=` · `/api/products/mine` · `/api/products/:id` | signed in |
| POST | `/api/products` | verified user |
| PATCH / DELETE | `/api/products/:id` | owner, Admin, Developer |
| POST | `/api/products/:id/images` (body = the photo file) | owner, Admin, Developer |
| GET / DELETE | `/api/images/:id` | signed in / owner, Admin, Developer |
| GET | `/api/sellers/:id` (`CALL sp_seller_summary`) | signed in |
| GET / POST | `/api/orders` | signed in / verified user |
| GET / PATCH / DELETE | `/api/orders/:id` | buyer or seller of that order |
| POST | `/api/orders/:id/accept` · `/confirm` (`CALL sp_confirm_handover`) · `/cancel` | seller / both / both |
| GET / POST / PATCH / DELETE | `/api/reviews/mine` · `/api/reviews` · `/api/reviews/:id` | buyer (staff may delete) |
| GET | `/api/categories` | signed in |
| GET / POST / PATCH / DELETE | `/api/categories/manage` · `/api/categories` · `/api/categories/:id` | Admin, Developer |
| GET / PATCH | `/api/users` · `/api/users/:id` (`role` = Developer only) | Admin, Developer |
| GET | `/api/developer/database` | Developer |

`requests.http` contains ready-made test requests.

## 5. Grading checklist
| Criterion | Where |
|---|---|
| ER + schema (6) | 6 tables, 6 FKs in `sql/uniloop_setup.sql` |
| CRUD (7) | products, categories, orders, reviews, photos, users – all through the UI |
| UI (3) | 18 pages in `public/`, top bar on desktop, tab bar on phones |
| Roles (4) | table above; try it on `access.html` |
| Security (4) | every value uses `?` placeholders; `ORDER BY` only from fixed choices (`productController.list`); DB login in `.env`; `errors.js` sends generic messages only; passwords hashed with bcrypt |
| SQL features (3) | **Confirm Handover** button → `sp_confirm_handover` → trigger `tr_order_status` marks the product sold (cancel → available again); `tr_review_completed` refuses early reviews; seller page → `sp_seller_summary` |

## 6. Submit
The project folder zipped **without** `node_modules`, `.env` and `data/uploads` photos.
