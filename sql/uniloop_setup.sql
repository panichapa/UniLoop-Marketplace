-- uniloop_setup.sql - run this FIRST in MySQL Workbench (whole file).
-- It creates a fresh `uniloop` database: 6 tables, 6 foreign keys and demo data.
-- Then run uniloop_routines.sql for the stored procedures and triggers.
DROP DATABASE IF EXISTS uniloop;
CREATE DATABASE uniloop;
USE uniloop;

-- App users (people who log in to the website). The Node code checks role.
CREATE TABLE users (
  user_id        INT AUTO_INCREMENT PRIMARY KEY,
  display_name   VARCHAR(80)  NOT NULL,
  email          VARCHAR(254) NOT NULL UNIQUE,
  password_hash  VARCHAR(255) NOT NULL,                 -- bcrypt hash, never the password
  role           ENUM('developer','admin','user') NOT NULL DEFAULT 'user',
  account_status ENUM('active','suspended') NOT NULL DEFAULT 'active',
  verified_at    DATETIME NULL,                         -- NULL = identity not checked yet
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE categories (
  category_id INT AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(60)  NOT NULL UNIQUE,
  description VARCHAR(255) NULL,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE             -- inactive = hidden from new listings
);

-- One row = one second-hand item.   users 1 -> N products,  categories 1 -> N products
CREATE TABLE products (
  product_id      INT AUTO_INCREMENT PRIMARY KEY,
  seller_id       INT NOT NULL,
  category_id     INT NOT NULL,
  title           VARCHAR(120) NOT NULL,
  description     TEXT NOT NULL,
  price           DECIMAL(10,2) NOT NULL CHECK (price > 0),
  condition_label ENUM('like_new','good','fair') NOT NULL,
  pickup_location VARCHAR(160) NOT NULL,
  status          ENUM('available','reserved','sold','hidden') NOT NULL DEFAULT 'available',
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (seller_id)   REFERENCES users(user_id),
  FOREIGN KEY (category_id) REFERENCES categories(category_id)
);

-- A request to buy one product.   users 1 -> N orders,  products 1 -> N orders
CREATE TABLE orders (
  order_id            INT AUTO_INCREMENT PRIMARY KEY,
  buyer_id            INT NOT NULL,
  product_id          INT NOT NULL,
  agreed_price        DECIMAL(10,2) NOT NULL,
  meeting_location    VARCHAR(160) NOT NULL,
  meeting_at          DATETIME NOT NULL,
  status              ENUM('pending','accepted','completed','cancelled') NOT NULL DEFAULT 'pending',
  buyer_confirmed_at  DATETIME NULL,                    -- set by sp_confirm_handover
  seller_confirmed_at DATETIME NULL,
  completed_at        DATETIME NULL,
  cancelled_at        DATETIME NULL,
  created_at          TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (buyer_id)   REFERENCES users(user_id),
  FOREIGN KEY (product_id) REFERENCES products(product_id)
);

-- The buyer reviews a completed order.   orders 1 -> 0..1 reviews (UNIQUE order_id)
CREATE TABLE reviews (
  review_id  INT AUTO_INCREMENT PRIMARY KEY,
  order_id   INT NOT NULL UNIQUE,
  rating     TINYINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment    VARCHAR(1000) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (order_id) REFERENCES orders(order_id)
);

-- Up to 5 photos per listing (checked in Node). The first photo is the cover.
-- products 1 -> N product_images; deleting a product deletes its photo rows (CASCADE).
CREATE TABLE product_images (
  image_id   INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  file_name  VARCHAR(80) NOT NULL,                      -- the file in data/uploads
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
);

-- ---------------------------------------------------------------- demo data
INSERT INTO categories (name, description) VALUES
  ('Books',           'Textbooks, readers and lecture notes'),
  ('Electronics',     'Headphones, chargers and small devices'),
  ('Dorm essentials', 'Lamps, storage and room basics'),
  ('Study tools',     'Calculators, stationery and lab gear');

-- Demo accounts. Hashes made with: node -e "require('bcryptjs').hash('UniLoopUser#2026', 10).then(console.log)"
--   tester.user@university.ac.th       UniLoopUser#2026     user
--   tester.admin@university.ac.th      UniLoopAdmin#2026    admin
--   tester.developer@university.ac.th  UniLoopDev#2026      developer
--   tester.seller@university.ac.th     UniLoopSeller#2026   user (owns the demo listings)
INSERT INTO users (display_name, email, password_hash, role, verified_at) VALUES
  ('Tester User',      'tester.user@university.ac.th',      '$2b$10$7.XCWXwT.o5wySpJijv2p.PTe1VR8E06by8dQfQ8ReBGenlwSuSxy', 'user',      NOW()),
  ('Tester Admin',     'tester.admin@university.ac.th',     '$2b$10$Y/xs6Bpa1FtU.v.xX26jfelhYWOYvQaclyNdGFBTuxw.gURz23Mke', 'admin',     NOW()),
  ('Tester Developer', 'tester.developer@university.ac.th', '$2b$10$tN8i424.XejMyF8GTEm.4O79UnD10R4p8MQz4rxOTNKWf5mXf.hMG', 'developer', NOW()),
  ('Tester Seller',    'tester.seller@university.ac.th',    '$2b$10$fyv1ZOlbm5VujSkWq9UL6e/Nj9mXr2M4ifG2/6ImKmiq4orK9galC', 'user',      NOW());

INSERT INTO products (seller_id, category_id, title, description, price, condition_label, pickup_location) VALUES
  (4, 1, 'Calculus: Early Transcendentals (8th ed.)', 'Light pencil notes in chapters 2-4. No torn pages.', 450.00, 'good',     'SIIT Bangkadi, Building 1 lobby'),
  (4, 2, 'Wireless headphones',                     'Battery still lasts about 15 hours. Comes with the case.', 890.00, 'like_new', 'Rangsit library entrance'),
  (4, 3, 'LED desk lamp with USB port',              'Three brightness levels. Small scratch on the base.', 250.00, 'fair',     'Dorm C front desk'),
  (4, 4, 'Casio fx-991EX scientific calculator',     'Allowed in most exams. New battery.', 520.00, 'like_new', 'SIIT Bangkadi, Building 3 cafe');

SELECT * FROM users;
SELECT * FROM products;
