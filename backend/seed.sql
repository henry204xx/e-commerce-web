CREATE TYPE user_role AS ENUM ('BUYER', 'SELLER', 'ADMIN');

CREATE TABLE users (
    user_id SERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    password VARCHAR(255) NOT NULL,
    role user_role NOT NULL,
    name VARCHAR(255) NOT NULL,
    address TEXT NOT NULL,
    balance INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE stores (
    store_id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    store_name VARCHAR(100) UNIQUE NOT NULL,
    store_description TEXT,
    store_logo_path VARCHAR(255),
    balance INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX idx_users_email_unique ON users(LOWER(email));
CREATE INDEX idx_stores_user_id ON stores(user_id);

CREATE TYPE product_status AS ENUM ('ACTIVE', 'INACTIVE');

CREATE TABLE categories (
    category_id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE products (
    product_id SERIAL PRIMARY KEY,
    store_id INTEGER NOT NULL REFERENCES stores(store_id) ON DELETE CASCADE,
    product_name VARCHAR(200) NOT NULL,
    description TEXT,
    price INTEGER NOT NULL CHECK (price >= 0),
    stock INTEGER NOT NULL CHECK (stock >= 0),
    status product_status NOT NULL DEFAULT 'ACTIVE',
    main_image_path VARCHAR(255),
    deleted_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE category_items (
    category_id INTEGER NOT NULL REFERENCES categories(category_id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
    PRIMARY KEY (category_id, product_id)
);

CREATE TYPE order_status AS ENUM ('waiting_approval', 'approved', 'rejected', 'on_delivery', 'received');

CREATE TABLE orders (
    order_id SERIAL PRIMARY KEY,
    buyer_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    store_id INTEGER NOT NULL REFERENCES stores(store_id) ON DELETE CASCADE,
    total_price INTEGER NOT NULL CHECK (total_price >= 0),
    shipping_address TEXT NOT NULL,
    status order_status NOT NULL DEFAULT 'waiting_approval',
    reject_reason TEXT,
    confirmed_at TIMESTAMP,
    delivery_time TIMESTAMP,
    received_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE order_items (
    order_item_id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    price_at_order INTEGER NOT NULL CHECK (price_at_order >= 0),
    subtotal INTEGER NOT NULL CHECK (subtotal >= 0)
);

CREATE INDEX idx_categories_name ON categories(name);
CREATE INDEX idx_products_store ON products(store_id);
CREATE INDEX idx_products_status ON products(status);
CREATE INDEX idx_products_deleted_at ON products(deleted_at);
CREATE INDEX idx_orders_store_status ON orders(store_id, status);
CREATE INDEX idx_order_items_order ON order_items(order_id);

CREATE TABLE cart_items (
    cart_item_id SERIAL PRIMARY KEY,
    buyer_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_cart_buyer_id ON cart_items(buyer_id);
CREATE INDEX idx_cart_product_id ON cart_items(product_id);
CREATE UNIQUE INDEX idx_cart_buyer_product ON cart_items(buyer_id, product_id);

-- Insert Categories
INSERT INTO categories (name) VALUES
('Elektronik'),
('Fashion Pria'),
('Fashion Wanita'),
('Kesehatan'),
('Kecantikan'),
('Peralatan Rumah Tangga'),
('Hobi dan Koleksi'),
('Olahraga'),
('Bayi dan Anak'),
('Makanan dan Minuman');

-- Insert Admin User (HARDCODED)
-- Email: admin@nimonspedia.com
-- Password: Admin123@ (hashed with bcrypt)
INSERT INTO users (email, password, role, name, address, balance) VALUES
('admin@nimonspedia.com', '$2b$10$uOBc3aXUapqESMypIwzbfe6gO748u7N2P8JED2W.zVPw9Nu.jx1c.', 'ADMIN', 'Admin Nimonspedia', 'Kantor Pusat Nimonspedia, Jakarta', 0);

-- Insert Buyers (10 buyers)
-- Password is "Password123@" (without quotes)
INSERT INTO users (email, password, role, name, address, balance) VALUES
('buyer1@example.com', '$2y$10$1vcEqXBDixXcBm0MoC9OnuEQ/pW7tpkZyUMrNeEzg4m4fxGfCQsNm', 'BUYER', 'Buyer Satu', 'Jl. Buyer No. 1, Jakarta', 0),
('buyer2@example.com', '$2y$10$MAmWHUEuTcfPufKwkBt7leq40fX8UQkyUlvFiOT6TlZzcGs7xv39u', 'BUYER', 'Buyer Dua', 'Jl. Buyer No. 2, Bandung', 0),
('buyer3@example.com', '$2y$10$Fw5Cygf1e5cgnox.qll0u.YjYuTV9WC6qOkl58l7zb12cH0oksUei', 'BUYER', 'Buyer Tiga', 'Jl. Buyer No. 3, Surabaya', 0),
('buyer4@example.com', '$2y$10$QDTZKhsqTx11BJZ3/YjYx.76ryOFZy2/jLPkD.RQMgMo5FYqheG6e', 'BUYER', 'Buyer Empat', 'Jl. Buyer No. 4, Medan', 0),
('buyer5@example.com', '$2y$10$LNLqKuCo9shXp1yrtPuzFumSfypQZ80t48T0w5.FNmimfNUb2Jd9G', 'BUYER', 'Buyer Lima', 'Jl. Buyer No. 5, Semarang', 0),
('buyer6@example.com', '$2y$10$LlaBsYVcWuw4zCZlBYffm./M1uPtsSkw0HFbmcbX6Zi7KpG.dZo66', 'BUYER', 'Buyer Enam', 'Jl. Buyer No. 6, Makassar', 0),
('buyer7@example.com', '$2y$10$.sLqNdeqcH5VfXtmmZa8.O8wRBy0I.IAz67C3y6pNlIbd2hBf7HXS', 'BUYER', 'Buyer Tujuh', 'Jl. Buyer No. 7, Palembang', 0),
('buyer8@example.com', '$2y$10$lnivsY8xDAD26TgcuOJ4quPWDOpDjXiFMxi7v5QK4tbvovVGemtEC', 'BUYER', 'Buyer Delapan', 'Jl. Buyer No. 8, Denpasar', 0),
('buyer9@example.com', '$2y$10$SyBDhkL845lZdNLR5UuPhu6xmXZ.fw0gF3FGysk3CVjY27JPfK4wu', 'BUYER', 'Buyer Sembilan', 'Jl. Buyer No. 9, Yogyakarta', 0),
('buyer10@example.com', '$2y$10$9Pxb3st0psjPW3r4.bjA5OEgYpjE1fCdKO/MpvD3i4XCr2QGJJHKy', 'BUYER', 'Buyer Sepuluh', 'Jl. Buyer No. 10, Malang', 0);

-- Insert Sellers (10 sellers)
-- Password: (same as buyers)
INSERT INTO users (email, password, role, name, address, balance) VALUES
('seller1@example.com', '$2y$10$9iRnwztJcvClOJ4Pxs2W..aXaEPhxWV2.T1Q5Gapy8I9.Ky5f4CNW', 'SELLER', 'Seller Satu', 'Jl. Toko No. 1, Jakarta', 0),
('seller2@example.com', '$2y$10$qDUWI23.sP/XOYmBSPaoNuRgo4W1sdrwIV731plS017RVO0SvYDXq', 'SELLER', 'Seller Dua', 'Jl. Toko No. 2, Bandung', 0),
('seller3@example.com', '$2y$10$5WUIoMnVLt8UEcdiERViBujxlxV1J/Kkzd.coqr9cstAQiWAbcfHq', 'SELLER', 'Seller Tiga', 'Jl. Toko No. 3, Surabaya', 0),
('seller4@example.com', '$2y$10$KOz5gOba7mQKYwGenv8hbevshJFr5mQro5n5zAdE5ME7ieeFt.Smy', 'SELLER', 'Seller Empat', 'Jl. Toko No. 4, Medan', 0),
('seller5@example.com', '$2y$10$TGrH162oH8nmqPyox8FJRu79G3Zev4AyOD.u/LmgrXsPaHIj7XKM6', 'SELLER', 'Seller Lima', 'Jl. Toko No. 5, Semarang', 0),
('seller6@example.com', '$2y$10$NBexT.MjzBHFkllhoxpewO8APLeyIBDBgBDtNrUdl9OObBSSIZErC', 'SELLER', 'Seller Enam', 'Jl. Toko No. 6, Makassar', 0),
('seller7@example.com', '$2y$10$lpdqCAfA0uubCuOG375mu.e2UPZQTDYZypjjRrbceLDBpXUnYYb/a', 'SELLER', 'Seller Tujuh', 'Jl. Toko No. 7, Palembang', 0),
('seller8@example.com', '$2y$10$qlIDL5nGG7p6rqsPOyfoG.peCM9p3AHgcmvC9Mw75vEFvv6XIonNO', 'SELLER', 'Seller Delapan', 'Jl. Toko No. 8, Denpasar', 0),
('seller9@example.com', '$2y$10$QPkbgzlpKyuB.4XAbGtufuWwitE1eY5Zo83rl5W5fZKMmS4LFrBvW', 'SELLER', 'Seller Sembilan', 'Jl. Toko No. 9, Yogyakarta', 0),
('seller10@example.com', '$2y$10$5aTXzxCQZdnmkdaSrI2X3.5TdgRHt1HdI7B0E9EXeBSAZdKaYZCa.', 'SELLER', 'Seller Sepuluh', 'Jl. Toko No. 10, Malang', 0);

-- Insert Stores
-- Stores for Sellers (user_id 12-21)
INSERT INTO stores (user_id, store_name, store_description, store_logo_path, balance) VALUES
(12, 'Toko Elektronik Jaya', '<p>Menjual berbagai produk elektronik berkualitas dengan harga terbaik.</p>', '/uploads/stores/profile.webp', 0),
(13, 'Fashion Store Premium', '<p>Toko fashion terlengkap untuk pria dan wanita.</p>', '/uploads/stores/profile.webp', 0),
(14, 'Gadget Paradise', '<p>Surga gadget dengan produk terbaru dan terpercaya.</p>', '/uploads/stores/profile.webp', 0),
(15, 'Health & Beauty Shop', '<p>Produk kesehatan dan kecantikan pilihan.</p>', '/uploads/stores/profile.webp', 0),
(16, 'Home Living Store', '<p>Peralatan rumah tangga modern dan berkualitas.</p>', '/uploads/stores/profile.webp', 0),
(17, 'Sport Gear Indonesia', '<p>Perlengkapan olahraga untuk atlet dan pecinta fitness.</p>', '/uploads/stores/profile.webp', 0),
(18, 'Baby & Kids Corner', '<p>Segala kebutuhan bayi dan anak-anak terlengkap.</p>', '/uploads/stores/profile.webp', 0),
(19, 'Food & Beverage Hub', '<p>Makanan dan minuman berkualitas untuk keluarga Indonesia.</p>', '/uploads/stores/profile.webp', 0),
(20, 'Hobby Collection Shop', '<p>Koleksi hobi dan mainan untuk semua usia.</p>', '/uploads/stores/profile.webp', 0),
(21, 'Fashion Trends', '<p>Mengikuti tren fashion terkini dengan harga terjangkau.</p>', '/uploads/stores/profile.webp', 0);

-- Generate products
DO $$
DECLARE
    store_counter INT;
    product_counter INT;
    category_id_var INT;
    total_products INT := 10000;
    products_per_store INT;
    product_name_var VARCHAR(200);
    price_var INT;
    stock_var INT;
    desc_var TEXT;
BEGIN
    products_per_store := total_products / 10; -- 1000 products per store

    FOR store_counter IN 1..10 LOOP -- Stores have store_id 1-10
        FOR product_counter IN 1..products_per_store LOOP
            category_id_var := (RANDOM() * 9 + 1)::INT;

            product_name_var := CASE category_id_var
                WHEN 1 THEN 'Produk Elektronik ' || store_counter || '-' || product_counter
                WHEN 2 THEN 'Fashion Pria ' || store_counter || '-' || product_counter
                WHEN 3 THEN 'Fashion Wanita ' || store_counter || '-' || product_counter
                WHEN 4 THEN 'Produk Kesehatan ' || store_counter || '-' || product_counter
                WHEN 5 THEN 'Produk Kecantikan ' || store_counter || '-' || product_counter
                WHEN 6 THEN 'Peralatan Rumah ' || store_counter || '-' || product_counter
                WHEN 7 THEN 'Hobi & Koleksi ' || store_counter || '-' || product_counter
                WHEN 8 THEN 'Alat Olahraga ' || store_counter || '-' || product_counter
                WHEN 9 THEN 'Bayi & Anak ' || store_counter || '-' || product_counter
                ELSE 'Makanan & Minuman ' || store_counter || '-' || product_counter
            END;

            price_var := (RANDOM() * 4990000 + 10000)::INT;
            stock_var := (RANDOM() * 995 + 5)::INT;
            desc_var := '<p>Produk berkualitas tinggi untuk memenuhi kebutuhan Anda. Terjamin original dan bergaransi resmi.</p>';

            -- Insert product
            INSERT INTO products (store_id, product_name, description, price, stock, status, main_image_path)
            VALUES (
                store_counter,
                product_name_var,
                desc_var,
                price_var,
                stock_var,
                'ACTIVE',
                '/uploads/products/product.png'
            );

            -- Link to category
            INSERT INTO category_items (category_id, product_id)
            VALUES (category_id_var, (SELECT currval('products_product_id_seq')));
        END LOOP;
    END LOOP;
END $$;


-- ============================================
-- MILESTONE 2 TABLES
-- ============================================

-- Auction Tables
CREATE TYPE auction_status AS ENUM ('scheduled', 'active', 'ended', 'cancelled');

CREATE TABLE auctions (
    auction_id SERIAL PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(product_id) ON DELETE CASCADE,
    starting_price INTEGER NOT NULL CHECK (starting_price >= 0),
    current_price INTEGER NOT NULL CHECK (current_price >= 0),
    min_increment INTEGER NOT NULL CHECK (min_increment > 0),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    start_time TIMESTAMP NOT NULL,
    end_time TIMESTAMP,
    status auction_status NOT NULL DEFAULT 'scheduled',
    winner_id INTEGER REFERENCES users(user_id) ON DELETE SET NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE auction_bids (
    bid_id SERIAL PRIMARY KEY,
    auction_id INTEGER NOT NULL REFERENCES auctions(auction_id) ON DELETE CASCADE,
    bidder_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    bid_amount INTEGER NOT NULL CHECK (bid_amount > 0),
    bid_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_auctions_product ON auctions(product_id);
CREATE INDEX idx_auctions_status ON auctions(status);
CREATE INDEX idx_auction_bids_auction ON auction_bids(auction_id);
CREATE INDEX idx_auction_bids_bidder ON auction_bids(bidder_id);

-- Chat Tables
CREATE TABLE chat_rooms (
    store_id INTEGER NOT NULL REFERENCES stores(store_id) ON DELETE CASCADE,
    buyer_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    last_message_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (store_id, buyer_id)
);

CREATE TYPE message_type AS ENUM ('text', 'image', 'item_preview');

CREATE TABLE chat_messages (
    message_id SERIAL PRIMARY KEY,
    store_id INTEGER NOT NULL,
    buyer_id INTEGER NOT NULL,
    sender_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    message_type message_type NOT NULL DEFAULT 'text',
    content TEXT NOT NULL,
    product_id INTEGER REFERENCES products(product_id) ON DELETE SET NULL,
    is_read BOOLEAN DEFAULT FALSE,
    delivered_at TIMESTAMP DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (store_id, buyer_id) REFERENCES chat_rooms(store_id, buyer_id) ON DELETE CASCADE
);

CREATE INDEX idx_chat_rooms_buyer ON chat_rooms(buyer_id);
CREATE INDEX idx_chat_rooms_store ON chat_rooms(store_id);
CREATE INDEX idx_chat_messages_room ON chat_messages(store_id, buyer_id);
CREATE INDEX idx_chat_messages_sender ON chat_messages(sender_id);
CREATE INDEX idx_chat_messages_delivered ON chat_messages(delivered_at);

-- Push Notification Tables
CREATE TABLE push_subscriptions (
    subscription_id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL,
    p256dh_key VARCHAR(255) NOT NULL,
    auth_key VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, endpoint)
);

CREATE TABLE push_preferences (
    user_id INTEGER PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
    chat_enabled BOOLEAN DEFAULT TRUE,
    auction_enabled BOOLEAN DEFAULT TRUE,
    order_enabled BOOLEAN DEFAULT TRUE,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_push_subscriptions_user ON push_subscriptions(user_id);

-- Feature Flags Type
CREATE TYPE feature_flag_type AS ENUM ('checkout_enabled', 'chat_enabled', 'auction_enabled');

-- Feature Access Table
CREATE TABLE user_feature_access (
    access_id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(user_id) ON DELETE CASCADE,
    feature_name feature_flag_type NOT NULL,
    is_enabled BOOLEAN DEFAULT TRUE,
    reason TEXT,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, feature_name)
);

CREATE INDEX idx_feature_access_user ON user_feature_access(user_id);
CREATE INDEX idx_feature_access_feature ON user_feature_access(feature_name);
