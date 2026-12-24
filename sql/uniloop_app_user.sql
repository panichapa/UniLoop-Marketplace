-- uniloop_app_user.sql - OPTIONAL (Lab 10 least privilege). Run as root after the two other files.
-- The web app can then log in as uniloop_app: it can read/write rows and CALL procedures,
-- but it cannot DROP, ALTER or CREATE anything. Put this login in .env.
DROP USER IF EXISTS 'uniloop_app'@'localhost';
CREATE USER 'uniloop_app'@'localhost' IDENTIFIED BY 'change_this_password';
GRANT SELECT, INSERT, UPDATE, DELETE, EXECUTE ON uniloop.* TO 'uniloop_app'@'localhost';
