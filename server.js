// server.js - entry point
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });   // load .env first
const express = require('express');
const session = require('express-session');
const { loadUser } = require('./middleware/auth');

const authRouter = require('./routes/auth');
const categoriesRouter = require('./routes/categories');
const productsRouter = require('./routes/products');
const sellersRouter = require('./routes/sellers');
const imagesRouter = require('./routes/images');
const ordersRouter = require('./routes/orders');
const reviewsRouter = require('./routes/reviews');
const usersRouter = require('./routes/users');
const developerRouter = require('./routes/developer');

const app = express();
app.use(express.json());

// Login session: the browser keeps only a random cookie, the user id stays on the server.
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'strict' },
}));

// Every page except login/register needs a signed-in user.
app.use((req, res, next) => {
  const isPage = req.path === '/' || req.path.endsWith('.html');
  const isPublic = req.path === '/login.html' || req.path === '/register.html';
  if (isPage && !isPublic && !req.session.userId) return res.redirect('/login.html');
  next();
});
app.use(express.static(path.join(__dirname, 'public')));   // front-end: http://localhost:3000

app.use('/api', loadUser);   // req.user = the signed-in account, read from MySQL on every request
app.use('/api', authRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/products', productsRouter);
app.use('/api/sellers', sellersRouter);
app.use('/api/images', imagesRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/users', usersRouter);
app.use('/api/developer', developerRouter);

app.use((req, res) => res.status(404).json({ error: 'not found' }));
// bad JSON or a file that is too big: answer with a short message, not a stack trace
app.use((err, req, res, next) => res.status(err.status || 500).json({ error: 'The request could not be read.' }));

const PORT = Number(process.env.PORT || 3000);
if (require.main === module) {
  app.listen(PORT, () => console.log(`UniLoop server on http://localhost:${PORT}`));
}
module.exports = app;
