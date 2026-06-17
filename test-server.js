const express = require('express');
const app = express();

app.get('/test', (req, res) => {
  console.log('Received request');
  res.json({ message: 'Test successful' });
});

app.listen(5000, '0.0.0.0', () => {
  console.log('Test server listening on port 5000');
});
