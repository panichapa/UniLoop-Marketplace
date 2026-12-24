-- uniloop_routines.sql - run SECOND, after uniloop_setup.sql.
-- 2 stored procedures + 2 triggers. Keep the DELIMITER lines around every routine and trigger.
USE uniloop;

-- ---------- Stored procedure 1: confirm the handover ----------
-- The buyer and the seller each press "Confirm Handover" (POST /api/orders/:id/confirm).
-- When both have confirmed, the order becomes 'completed'.
DROP PROCEDURE IF EXISTS sp_confirm_handover;
DELIMITER //
CREATE PROCEDURE sp_confirm_handover(IN p_user INT, IN p_order INT)
BEGIN
  DECLARE v_buyer INT;
  DECLARE v_seller INT;
  DECLARE v_status VARCHAR(16);

  SELECT o.buyer_id, p.seller_id, o.status INTO v_buyer, v_seller, v_status
    FROM orders o JOIN products p ON p.product_id = o.product_id
   WHERE o.order_id = p_order;

  IF v_status IS NULL OR v_status <> 'accepted' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Order must be accepted';
  END IF;

  IF p_user = v_buyer THEN
    UPDATE orders SET buyer_confirmed_at = NOW() WHERE order_id = p_order;
  ELSEIF p_user = v_seller THEN
    UPDATE orders SET seller_confirmed_at = NOW() WHERE order_id = p_order;
  ELSE
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Not an order participant';
  END IF;

  -- both confirmed -> completed (the trigger tr_order_status then marks the product 'sold')
  UPDATE orders SET status = 'completed', completed_at = NOW()
   WHERE order_id = p_order AND buyer_confirmed_at IS NOT NULL AND seller_confirmed_at IS NOT NULL;

  SELECT order_id, status, buyer_confirmed_at, seller_confirmed_at FROM orders WHERE order_id = p_order;
END //
DELIMITER ;

-- ---------- Stored procedure 2: seller summary ----------
-- The seller page (GET /api/sellers/:id) calls CALL sp_seller_summary(?).
DROP PROCEDURE IF EXISTS sp_seller_summary;
DELIMITER //
CREATE PROCEDURE sp_seller_summary(IN p_seller INT)
BEGIN
  DECLARE v_sales INT;
  DECLARE v_reviews INT;
  DECLARE v_average DECIMAL(3,1);

  SELECT COUNT(*) INTO v_sales
    FROM orders o JOIN products p ON p.product_id = o.product_id
   WHERE p.seller_id = p_seller AND o.status = 'completed';

  SELECT COUNT(*), ROUND(AVG(r.rating), 1) INTO v_reviews, v_average
    FROM reviews r
    JOIN orders o   ON o.order_id = r.order_id
    JOIN products p ON p.product_id = o.product_id
   WHERE p.seller_id = p_seller;

  SELECT user_id AS seller_id, display_name, verified_at, created_at,
         v_sales AS completed_sales, v_reviews AS review_count, v_average AS average_rating
    FROM users WHERE user_id = p_seller;
END //
DELIMITER ;

-- ---------- Trigger 1: only completed orders can be reviewed ----------
DROP TRIGGER IF EXISTS tr_review_completed;
DELIMITER //
CREATE TRIGGER tr_review_completed
BEFORE INSERT ON reviews
FOR EACH ROW
BEGIN
  IF (SELECT status FROM orders WHERE order_id = NEW.order_id) <> 'completed' THEN
    SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'A review requires a completed order';
  END IF;
END //
DELIMITER ;

-- ---------- Trigger 2: keep the product status in step with its order ----------
--   order completed -> product 'sold'      order cancelled -> product 'available' again
DROP TRIGGER IF EXISTS tr_order_status;
DELIMITER //
CREATE TRIGGER tr_order_status
AFTER UPDATE ON orders
FOR EACH ROW
BEGIN
  IF NEW.status = 'completed' AND OLD.status <> 'completed' THEN
    UPDATE products SET status = 'sold' WHERE product_id = NEW.product_id;
  ELSEIF NEW.status = 'cancelled' AND OLD.status <> 'cancelled' THEN
    UPDATE products SET status = 'available' WHERE product_id = NEW.product_id;
  END IF;
END //
DELIMITER ;

SHOW PROCEDURE STATUS WHERE Db = 'uniloop';
SHOW TRIGGERS;
